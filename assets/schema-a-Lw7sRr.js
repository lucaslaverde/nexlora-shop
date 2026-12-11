const e=`-- =====================================================================================\r
-- Nexlora Shop · base de datos (Supabase / Postgres 15+)\r
-- Cómo usarlo: Supabase → SQL Editor → pegar TODO este archivo → Run. Se puede correr\r
-- varias veces: no borra datos.\r
--\r
-- Seguridad (resumen):\r
--  · Cada tienda tiene un dueño (auth.users). Solo el dueño lee o cambia sus datos (RLS).\r
--  · El público NO lee tablas: usa funciones (RPC) con reglas estrictas.\r
--  · Los precios, descuentos, envío y stock de un pedido los calcula el SERVIDOR con la\r
--    misma lógica de src/commerce/pricing.js. Lo que mande el navegador no cuenta.\r
--  · Los códigos de descuento nunca se publican; el servidor los valida.\r
--  · Límites anti-abuso: pedidos por celular, pedidos por minuto, reseñas y premios por hora.\r
-- =====================================================================================\r
\r
\r
-- ---------- Tablas ----------\r
create table if not exists public.shops (\r
  id uuid primary key default gen_random_uuid(),\r
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,\r
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,40}$'),\r
  name text not null check (length(name) between 1 and 80),\r
  order_seq int not null default 1000,\r
  created_at timestamptz not null default now()\r
);\r
\r
-- Todo lo del panel (productos, descuentos, CRM, páginas…) en un documento por tienda.\r
-- \`version\` evita que dos pestañas se pisen: se guarda solo si nadie guardó antes.\r
create table if not exists public.shop_admin (\r
  shop_id uuid primary key references public.shops(id) on delete cascade,\r
  data jsonb not null,\r
  version int not null default 1,\r
  updated_at timestamptz not null default now()\r
);\r
\r
-- Lo que ve el público (sin costos, sin clientes, sin códigos). Lo genera el panel al guardar.\r
create table if not exists public.shop_public (\r
  shop_id uuid primary key references public.shops(id) on delete cascade,\r
  data jsonb not null,\r
  updated_at timestamptz not null default now()\r
);\r
\r
-- Inventario: la verdad del stock (los pedidos lo descuentan aquí, sin carreras).\r
create table if not exists public.inventory (\r
  shop_id uuid not null references public.shops(id) on delete cascade,\r
  product_id text not null,\r
  variant_id text not null default '',\r
  stock int not null check (stock >= 0),\r
  primary key (shop_id, product_id, variant_id)\r
);\r
\r
-- Códigos emitidos por el servidor (premios de juegos) y usos de cualquier código.\r
create table if not exists public.codes (\r
  shop_id uuid not null references public.shops(id) on delete cascade,\r
  code text not null,\r
  data jsonb,              -- null = el código vive en el documento del panel; aquí solo se cuentan usos\r
  uses int not null default 0,\r
  created_at timestamptz not null default now(),\r
  primary key (shop_id, code)\r
);\r
\r
-- Pedidos (uno por fila) y bandeja de entrada (leads, reseñas, carritos) para el panel.\r
create table if not exists public.records (\r
  shop_id uuid not null references public.shops(id) on delete cascade,\r
  kind text not null check (kind in ('orders', 'inbox')),\r
  id text not null,\r
  data jsonb not null,\r
  created_at timestamptz not null default now(),\r
  updated_at timestamptz not null default now(),\r
  primary key (shop_id, kind, id)\r
);\r
create index if not exists records_recent on public.records (shop_id, kind, created_at desc);\r
\r
-- ---------- Permisos ----------\r
alter table public.shops enable row level security;\r
alter table public.shop_admin enable row level security;\r
alter table public.shop_public enable row level security;\r
alter table public.inventory enable row level security;\r
alter table public.codes enable row level security;\r
alter table public.records enable row level security;\r
\r
create or replace function public.nx_is_owner(p_shop uuid) returns boolean\r
language sql stable security definer set search_path = public as $$\r
  select exists (select 1 from public.shops where id = p_shop and owner_id = auth.uid());\r
$$;\r
\r
drop policy if exists shops_owner on public.shops;\r
create policy shops_owner on public.shops for all to authenticated\r
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());\r
drop policy if exists admin_owner on public.shop_admin;\r
create policy admin_owner on public.shop_admin for all to authenticated\r
  using (public.nx_is_owner(shop_id)) with check (public.nx_is_owner(shop_id));\r
drop policy if exists public_owner on public.shop_public;\r
create policy public_owner on public.shop_public for all to authenticated\r
  using (public.nx_is_owner(shop_id)) with check (public.nx_is_owner(shop_id));\r
drop policy if exists inventory_owner on public.inventory;\r
create policy inventory_owner on public.inventory for all to authenticated\r
  using (public.nx_is_owner(shop_id)) with check (public.nx_is_owner(shop_id));\r
drop policy if exists codes_owner on public.codes;\r
create policy codes_owner on public.codes for all to authenticated\r
  using (public.nx_is_owner(shop_id)) with check (public.nx_is_owner(shop_id));\r
drop policy if exists records_owner on public.records;\r
create policy records_owner on public.records for all to authenticated\r
  using (public.nx_is_owner(shop_id)) with check (public.nx_is_owner(shop_id));\r
\r
-- El público no toca tablas directamente.\r
revoke all on public.shops, public.shop_admin, public.shop_public, public.inventory, public.codes, public.records from anon;\r
grant select, insert, update, delete on public.shops, public.shop_admin, public.shop_public, public.inventory, public.codes, public.records to authenticated;\r
\r
-- ---------- Utilidades ----------\r
create or replace function public.nx_live(d jsonb, at timestamptz) returns boolean\r
language sql immutable as $$\r
  select coalesce((d->>'active')::boolean, false)\r
     and (nullif(d->>'startsAt', '') is null or (d->>'startsAt')::timestamptz <= at)\r
     and (nullif(d->>'endsAt', '') is null or (d->>'endsAt')::timestamptz >= at);\r
$$;\r
\r
create or replace function public.nx_money(n numeric) returns text\r
language sql immutable as $$ select '$' || replace(to_char(round(n), 'FM999,999,999,990'), ',', '.'); $$;\r
\r
-- Celular: últimos 10 dígitos. Correo: en minúscula.\r
create or replace function public.nx_phone(t text) returns text\r
language sql immutable as $$ select right(regexp_replace(coalesce(t, ''), '\\D', '', 'g'), 10); $$;\r
\r
create or replace function public.nx_same_person(a jsonb, b jsonb) returns boolean\r
language sql immutable as $$\r
  select (length(public.nx_phone(a->>'phone')) >= 7 and public.nx_phone(a->>'phone') = public.nx_phone(b->>'phone'))\r
      or (coalesce(a->>'email', '') <> '' and lower(btrim(a->>'email')) = lower(btrim(b->>'email')));\r
$$;\r
\r
-- Busca un código: primero en el panel, luego en los emitidos por el servidor; suma los usos del servidor.\r
create or replace function public.nx_find_code(p_shop uuid, doc jsonb, p_code text) returns jsonb\r
language plpgsql stable set search_path = public as $$\r
declare k text := upper(btrim(coalesce(p_code, ''))); d jsonb; u int;\r
begin\r
  if k = '' then return null; end if;\r
  select value into d from jsonb_array_elements(coalesce(doc->'discounts', '[]')) where upper(coalesce(value->>'code', '')) = k limit 1;\r
  if d is null and p_shop is not null then select c.data into d from public.codes c where c.shop_id = p_shop and c.code = k and c.data is not null; end if;\r
  if d is null then return null; end if;\r
  if p_shop is not null then\r
    select c.uses into u from public.codes c where c.shop_id = p_shop and c.code = k;\r
    d := d || jsonb_build_object('uses', greatest(coalesce((d->>'uses')::int, 0), coalesce(u, 0)));\r
  end if;\r
  return d;\r
end $$;\r
\r
-- Mismas reglas que validateCode() de pricing.js, y más estricto con los códigos personales.\r
create or replace function public.nx_code_error(doc jsonb, d jsonb, subtotal numeric, contact jsonb) returns text\r
language plpgsql stable as $$\r
declare cc jsonb;\r
begin\r
  if d is null then return 'Código no válido'; end if;\r
  if not coalesce((d->>'active')::boolean, false) then return 'Este código ya no está activo'; end if;\r
  if nullif(d->>'endsAt', '') is not null and (d->>'endsAt')::timestamptz < now() then return 'Este código ya venció'; end if;\r
  if nullif(d->>'startsAt', '') is not null and (d->>'startsAt')::timestamptz > now() then return 'Este código todavía no empieza'; end if;\r
  if subtotal < coalesce(nullif(d->>'minSubtotal', '')::numeric, 0) then return 'Mínimo de compra ' || public.nx_money((d->>'minSubtotal')::numeric); end if;\r
  if coalesce(nullif(d->>'limit', '')::int, 0) > 0 and coalesce((d->>'uses')::int, 0) >= (d->>'limit')::int then return 'Este código ya se usó'; end if;\r
  if contact is not null then\r
    if coalesce(d->>'contactKey', '') <> '' then\r
      if not public.nx_same_person(jsonb_build_object('phone', d->>'contactKey', 'email', d->>'contactKey'), contact) then return 'Este código es personal de otra persona'; end if;\r
    elsif coalesce(d->>'contactId', '') <> '' then\r
      select value into cc from jsonb_array_elements(coalesce(doc->'customers', '[]')) where value->>'id' = d->>'contactId' limit 1;\r
      if cc is not null and not public.nx_same_person(cc, contact) then return 'Este código es personal de otra persona'; end if;\r
    end if;\r
  end if;\r
  return null;\r
end $$;\r
\r
-- ---------- Precio del carrito: traducción fiel de priceCart() ----------\r
-- lines: [{ key, price, collection, qty }]   opts: { code, department, method, contact }\r
create or replace function public.nx_price(p_shop uuid, doc jsonb, lines jsonb, opts jsonb) returns jsonb\r
language plpgsql stable set search_path = public as $$\r
declare\r
  subtotal numeric := 0; tier_disc numeric := 0; tier_lines jsonb := '{}'; any_noncomb boolean := false;\r
  d jsonb; l jsonb; t jsonb; units int; off numeric; cur numeric;\r
  code jsonb; code_err text; code_disc numeric := 0; free_ship boolean := false; base numeric; code_note text := '';\r
  sh jsonb; zone jsonb; r jsonb; ship numeric := 0; after numeric; total numeric;\r
  c jsonb; cod_ok boolean := true; cod_why text; dep text := coalesce(opts->>'department', '');\r
begin\r
  select coalesce(sum((value->>'price')::numeric * (value->>'qty')::int), 0) into subtotal from jsonb_array_elements(lines);\r
  -- 1) Escalonado: cuenta juntas las unidades de todas las colecciones del descuento.\r
  for d in select value from jsonb_array_elements(coalesce(doc->'discounts', '[]')) where value->>'type' = 'escalonado' and public.nx_live(value, now()) loop\r
    select coalesce(sum((value->>'qty')::int), 0) into units from jsonb_array_elements(lines) where coalesce(d->'collections', '[]') ? (value->>'collection');\r
    if units = 0 then continue; end if;\r
    t := null;\r
    select value into t from jsonb_array_elements(coalesce(d->'tiers', '[]')) where (value->>'qty')::int <= units order by (value->>'qty')::int desc limit 1;\r
    if t is null then continue; end if;\r
    if not coalesce((d->>'combinable')::boolean, false) then any_noncomb := true; end if;\r
    for l in select value from jsonb_array_elements(lines) where coalesce(d->'collections', '[]') ? (value->>'collection') loop\r
      off := round((l->>'price')::numeric * (l->>'qty')::int * (t->>'pct')::numeric / 100);\r
      cur := coalesce((tier_lines->>(l->>'key'))::numeric, 0);\r
      if off > cur then tier_disc := tier_disc + off - cur; tier_lines := tier_lines || jsonb_build_object(l->>'key', off); end if;\r
    end loop;\r
  end loop;\r
  -- 2) Código (si el escalonado no es combinable, el código solo cubre las líneas sin escalonado).\r
  if coalesce(opts->>'code', '') <> '' then\r
    code := public.nx_find_code(p_shop, doc, opts->>'code');\r
    code_err := public.nx_code_error(doc, code, subtotal, opts->'contact');\r
    if code_err is null then\r
      if any_noncomb then\r
        select coalesce(sum((value->>'price')::numeric * (value->>'qty')::int), 0) into base from jsonb_array_elements(lines) where coalesce((tier_lines->>(value->>'key'))::numeric, 0) = 0;\r
        if base < subtotal - tier_disc then code_note := 'El código no se suma a los productos que ya tienen descuento escalonado.'; end if;\r
      else base := subtotal - tier_disc; end if;\r
      if code->>'type' = 'porcentaje' then code_disc := round(base * (code->>'value')::numeric / 100);\r
      elsif code->>'type' = 'fijo' then code_disc := least(base, (code->>'value')::numeric);\r
      elsif code->>'type' = 'envio' then free_ship := true; end if;\r
      if code->>'type' <> 'envio' and code_disc = 0 then code_note := 'Este código no aplica a productos que ya tienen descuento.'; end if;\r
    else code := null; end if;\r
  end if;\r
  -- 3) Envío por departamento.\r
  after := subtotal - tier_disc - code_disc;\r
  sh := doc->'settings'->'shipping';\r
  if sh is null or jsonb_typeof(sh) <> 'object' then\r
    r := doc->'settings'->'shippingRates'->0;\r
    ship := case when r is null then 0 when coalesce(nullif(r->>'freeFrom', '')::numeric, 0) > 0 and after >= (r->>'freeFrom')::numeric then 0 else coalesce((r->>'price')::numeric, 0) end;\r
  elsif opts->>'method' = 'recoger' and coalesce((sh->'pickup'->>'enabled')::boolean, false) then ship := 0;\r
  else\r
    select value into zone from jsonb_array_elements(coalesce(sh->'zones', '[]')) where coalesce(value->'departments', '[]') ? dep limit 1;\r
    ship := case when zone is not null then coalesce((zone->>'price')::numeric, 0) else coalesce((sh->>'restPrice')::numeric, 0) end;\r
    if coalesce(nullif(sh->>'freeFrom', '')::numeric, 0) > 0 and after >= (sh->>'freeFrom')::numeric then ship := 0; end if;\r
  end if;\r
  if free_ship then ship := 0; end if;\r
  total := greatest(0, after + ship);\r
  -- 4) Contra entrega.\r
  c := doc->'settings'->'cod';\r
  if c is null or not coalesce((c->>'enabled')::boolean, false) then cod_ok := false; cod_why := 'La tienda no ofrece pago contra entrega.';\r
  elsif dep <> '' and coalesce(c->'blockedDepartments', '[]') ? dep then cod_ok := false; cod_why := 'No hay pago contra entrega en ' || dep || '.';\r
  elsif coalesce(nullif(c->>'maxTotal', '')::numeric, 0) > 0 and total > (c->>'maxTotal')::numeric then cod_ok := false; cod_why := 'Contra entrega solo hasta ' || public.nx_money((c->>'maxTotal')::numeric) || '.';\r
  end if;\r
  return jsonb_build_object('subtotal', subtotal, 'tierDiscount', tier_disc, 'tierLines', tier_lines, 'codeDiscount', code_disc,\r
    'code', code, 'codeError', code_err, 'codeNote', code_note, 'shipping', ship, 'total', total, 'discount', tier_disc + code_disc,\r
    'cod', jsonb_build_object('ok', cod_ok, 'why', cod_why));\r
end $$;\r
\r
-- ---------- Público: leer la tienda ----------\r
create or replace function public.get_storefront(p_slug text) returns jsonb\r
language plpgsql stable security definer set search_path = public as $$\r
declare s public.shops; pub jsonb; inv jsonb;\r
begin\r
  select * into s from public.shops where slug = lower(p_slug);\r
  if s.id is null then return null; end if;\r
  select data into pub from public.shop_public where shop_id = s.id;\r
  select coalesce(jsonb_object_agg(product_id || case when variant_id = '' then '' else '::' || variant_id end, stock), '{}') into inv from public.inventory where shop_id = s.id;\r
  return jsonb_build_object('shop', jsonb_build_object('id', s.id, 'slug', s.slug, 'name', s.name), 'data', pub, 'stock', inv);\r
end $$;\r
\r
-- ---------- Público: precio en vivo (para que el checkout muestre lo mismo que se cobrará) ----------\r
create or replace function public.quote_cart(p_slug text, p_items jsonb, p_opts jsonb) returns jsonb\r
language plpgsql stable security definer set search_path = public as $$\r
declare s public.shops; doc jsonb; lines jsonb;\r
begin\r
  select * into s from public.shops where slug = lower(p_slug);\r
  if s.id is null then raise exception 'Tienda no encontrada'; end if;\r
  select data into doc from public.shop_admin where shop_id = s.id;\r
  lines := public.nx_lines(doc, p_items);\r
  return public.nx_price(s.id, doc, lines, p_opts) - 'code' - 'tierLines';\r
end $$;\r
\r
-- Convierte [{productId, variantId, qty}] en líneas con el precio REAL del panel.\r
create or replace function public.nx_lines(doc jsonb, p_items jsonb) returns jsonb\r
language plpgsql stable as $$\r
declare it jsonb; p jsonb; v jsonb; q int; out jsonb := '[]'; k text; n int := 0;\r
begin\r
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'El carrito está vacío'; end if;\r
  if jsonb_array_length(p_items) > 50 then raise exception 'Demasiados productos en un pedido'; end if;\r
  for it in select value from jsonb_array_elements(p_items) loop\r
    q := (it->>'qty')::int;\r
    if q is null or q < 1 or q > 99 then raise exception 'Cantidad no válida'; end if;\r
    select value into p from jsonb_array_elements(coalesce(doc->'products', '[]')) where value->>'id' = it->>'productId' limit 1;\r
    if p is null or coalesce(p->>'status', 'activo') <> 'activo' then raise exception 'Un producto ya no está disponible'; end if;\r
    v := null;\r
    if coalesce(it->>'variantId', '') <> '' then\r
      select value into v from jsonb_array_elements(coalesce(p->'variants', '[]')) where value->>'id' = it->>'variantId' limit 1;\r
      if v is null then raise exception 'Esa opción del producto ya no existe'; end if;\r
    elsif jsonb_array_length(coalesce(p->'variants', '[]')) > 0 then raise exception 'Elige una opción del producto';\r
    end if;\r
    k := (p->>'id') || case when v is null then '' else '::' || (v->>'id') end;\r
    -- Si la misma línea viene dos veces, se suman.\r
    if exists (select 1 from jsonb_array_elements(out) where value->>'key' = k) then\r
      select jsonb_agg(case when value->>'key' = k then value || jsonb_build_object('qty', (value->>'qty')::int + q) else value end) into out from jsonb_array_elements(out);\r
    else\r
      out := out || jsonb_build_array(jsonb_build_object('key', k, 'productId', p->>'id', 'variantId', v->>'id', 'qty', q,\r
        'price', coalesce((v->>'price')::numeric, (p->>'price')::numeric), 'collection', p->>'collection',\r
        'title', (p->>'title') || case when v is null then '' else ' · ' || (select string_agg(v->'options'->>(o.value->>'name'), ' / ' order by o.n) from jsonb_array_elements(coalesce(p->'options', '[]')) with ordinality o(value, n) where v->'options' ? (o.value->>'name')) end,\r
        'image', coalesce(nullif(v->>'image', ''), p->>'image'), 'stock', coalesce((v->>'stock')::int, (p->>'stock')::int, 0)));\r
    end if;\r
  end loop;\r
  return out;\r
end $$;\r
\r
-- ---------- Público: crear un pedido ----------\r
-- p_customer: { name, email, phone, department, city, address }   p_opts: { code, method, pay, notes, utm, channel }\r
create or replace function public.place_order(p_slug text, p_items jsonb, p_customer jsonb, p_opts jsonb) returns jsonb\r
language plpgsql volatile security definer set search_path = public as $$\r
declare\r
  s public.shops; doc jsonb; lines jsonb; pr jsonb; l jsonb; st int; num int; oid text; ord jsonb; contact jsonb;\r
  pay text := coalesce(p_opts->>'pay', 'transferencia'); recent int; k text;\r
begin\r
  select * into s from public.shops where slug = lower(p_slug);\r
  if s.id is null then raise exception 'Tienda no encontrada'; end if;\r
  -- Datos del cliente.\r
  if length(btrim(coalesce(p_customer->>'name', ''))) not between 2 and 80 then raise exception 'Escribe tu nombre'; end if;\r
  if coalesce(p_customer->>'email', '') !~ '^\\S+@\\S+\\.\\S+$' and length(public.nx_phone(p_customer->>'phone')) < 10 then raise exception 'Escribe un correo o un celular válido'; end if;\r
  if length(coalesce(p_customer->>'address', '')) > 200 or length(coalesce(p_customer->>'city', '')) > 80 or length(coalesce(p_opts->>'notes', '')) > 500 then raise exception 'Algún dato es demasiado largo'; end if;\r
  if pay not in ('contraentrega', 'transferencia', 'whatsapp') then raise exception 'Método de pago no válido'; end if;\r
  contact := jsonb_build_object('phone', p_customer->>'phone', 'email', p_customer->>'email');\r
  -- Anti-abuso: 3 pedidos por persona cada 10 min y 30 por tienda por minuto.\r
  select count(*) into recent from public.records r where r.shop_id = s.id and r.kind = 'orders' and r.created_at > now() - interval '10 minutes'\r
    and public.nx_same_person(r.data->'customer', contact);\r
  if recent >= 3 then raise exception 'Ya recibimos tus pedidos. Si necesitas otro, espera unos minutos.'; end if;\r
  select count(*) into recent from public.records r where r.shop_id = s.id and r.kind = 'orders' and r.created_at > now() - interval '1 minute';\r
  if recent >= 30 then raise exception 'La tienda está recibiendo muchos pedidos. Intenta en un minuto.'; end if;\r
\r
  select data into doc from public.shop_admin where shop_id = s.id for share;\r
  lines := public.nx_lines(doc, p_items);\r
  pr := public.nx_price(s.id, doc, lines, jsonb_build_object('code', p_opts->>'code', 'department', p_customer->>'department', 'method', p_opts->>'method', 'contact', contact));\r
  if coalesce(p_opts->>'code', '') <> '' and pr->>'codeError' is not null then raise exception '%', pr->>'codeError'; end if;\r
  if pay = 'contraentrega' and not (pr->'cod'->>'ok')::boolean then raise exception '%', pr->'cod'->>'why'; end if;\r
\r
  -- Stock: se bloquea la fila y se descuenta (dos clientes no pueden comprar la última unidad).\r
  for l in select value from jsonb_array_elements(lines) loop\r
    insert into public.inventory (shop_id, product_id, variant_id, stock)\r
      values (s.id, l->>'productId', coalesce(l->>'variantId', ''), greatest(0, (l->>'stock')::int)) on conflict do nothing;\r
    select i.stock into st from public.inventory i where i.shop_id = s.id and i.product_id = l->>'productId' and i.variant_id = coalesce(l->>'variantId', '') for update;\r
    if st < (l->>'qty')::int then\r
      raise exception 'Solo quedan % de «%»', st, l->>'title';\r
    end if;\r
    update public.inventory set stock = stock - (l->>'qty')::int where shop_id = s.id and product_id = l->>'productId' and variant_id = coalesce(l->>'variantId', '');\r
  end loop;\r
  -- Uso del código.\r
  if pr->'code' is not null and jsonb_typeof(pr->'code') = 'object' then\r
    k := upper(pr->'code'->>'code');\r
    insert into public.codes (shop_id, code, uses) values (s.id, k, coalesce((pr->'code'->>'uses')::int, 0) + 1)\r
      on conflict (shop_id, code) do update set uses = greatest(public.codes.uses, coalesce((pr->'code'->>'uses')::int, 0)) + 1;\r
  end if;\r
\r
  update public.shops set order_seq = greatest(order_seq,\r
    coalesce((select max((r.data->>'number')::int) from public.records r where r.shop_id = s.id and r.kind = 'orders'), 0)) + 1\r
    where id = s.id returning order_seq into num;\r
  oid := 'o_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);\r
  ord := jsonb_build_object(\r
    'id', oid, 'number', num, 'pending', true, 'customerId', null,\r
    'customer', jsonb_build_object('name', btrim(p_customer->>'name'), 'email', lower(btrim(coalesce(p_customer->>'email', ''))), 'phone', coalesce(p_customer->>'phone', ''), 'city', coalesce(p_customer->>'city', '')),\r
    'items', (select jsonb_agg(jsonb_build_object('productId', value->>'productId', 'variantId', value->>'variantId', 'title', value->>'title', 'price', (value->>'price')::numeric,\r
              'qty', (value->>'qty')::int, 'image', value->>'image', 'tierOff', coalesce((pr->'tierLines'->>(value->>'key'))::numeric, 0))) from jsonb_array_elements(lines)),\r
    'subtotal', pr->'subtotal', 'shipping', pr->'shipping', 'discount', pr->'discount', 'tierDiscount', pr->'tierDiscount', 'codeDiscount', pr->'codeDiscount', 'total', pr->'total',\r
    'payment', 'pendiente', 'fulfillment', 'sin preparar', 'channel', case when pay = 'whatsapp' then 'WhatsApp' else 'Tienda online' end,\r
    'createdAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),\r
    'department', p_customer->>'department', 'city', p_customer->>'city', 'address', p_customer->>'address', 'method', coalesce(p_opts->>'method', 'envio'),\r
    'paymentMethod', pay, 'codStatus', case when pay = 'contraentrega' then 'por-confirmar' else null end,\r
    'code', coalesce(pr->'code'->>'code', ''), 'notes', coalesce(p_opts->>'notes', ''), 'utm', p_opts->'utm');\r
  insert into public.records (shop_id, kind, id, data) values (s.id, 'orders', oid, ord);\r
  return jsonb_build_object('id', oid, 'number', num, 'total', pr->'total', 'subtotal', pr->'subtotal', 'shipping', pr->'shipping', 'discount', pr->'discount');\r
end $$;\r
\r
-- ---------- Público: premio de un juego ----------\r
-- Una vez por persona y juego. El servidor emite el código (personal, 1 uso, con vencimiento).\r
create or replace function public.claim_prize(p_slug text, p_game text, p_prize text, p_contact jsonb) returns jsonb\r
language plpgsql volatile security definer set search_path = public as $$\r
declare s public.shops; doc jsonb; g jsonb; pz jsonb; key text; prev jsonb; v_code text; letters text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; n int;\r
begin\r
  select * into s from public.shops where slug = lower(p_slug);\r
  if s.id is null then raise exception 'Tienda no encontrada'; end if;\r
  key := case when length(public.nx_phone(p_contact->>'phone')) >= 10 then public.nx_phone(p_contact->>'phone')\r
              when coalesce(p_contact->>'email', '') ~ '^\\S+@\\S+\\.\\S+$' then lower(btrim(p_contact->>'email')) end;\r
  if key is null then raise exception 'Escribe un WhatsApp (10 dígitos) o un correo válido.'; end if;\r
  select data into doc from public.shop_admin where shop_id = s.id;\r
  select value into g from jsonb_array_elements(coalesce(doc->'games', '[]')) where value->>'id' = p_game and coalesce((value->>'active')::boolean, false) limit 1;\r
  if g is null then raise exception 'Este juego ya terminó'; end if;\r
  select value into pz from jsonb_array_elements(g->'prizes') where value->>'id' = p_prize limit 1;\r
  if pz is null then raise exception 'Premio no válido'; end if;\r
  -- Ya jugó: se le devuelve el mismo código.\r
  select c.data into prev from public.codes c where c.shop_id = s.id and c.data->>'origin' = 'juego:' || p_game and c.data->>'contactKey' = key limit 1;\r
  if prev is not null then return jsonb_build_object('code', prev->>'code', 'again', true); end if;\r
  select count(*) into n from public.records where shop_id = s.id and kind = 'inbox' and created_at > now() - interval '1 hour' and data->>'type' = 'juego';\r
  if n >= 300 then raise exception 'Intenta más tarde'; end if;\r
  if pz->>'kind' in ('porcentaje', 'fijo', 'envio') then\r
    loop\r
      v_code := 'GANA-' || (select string_agg(substr(letters, 1 + floor(random() * length(letters))::int, 1), '') from generate_series(1, 5));\r
      exit when not exists (select 1 from public.codes c where c.shop_id = s.id and c.code = v_code);\r
    end loop;\r
    insert into public.codes (shop_id, code, data) values (s.id, v_code, jsonb_build_object('id', 'd_' || lower(v_code), 'code', v_code, 'type', pz->>'kind', 'value', coalesce((pz->>'value')::numeric, 0),\r
      'minSubtotal', coalesce((g->>'minSubtotal')::numeric, 0), 'uses', 0, 'limit', 1, 'active', true, 'personal', true, 'contactKey', key,\r
      'endsAt', to_char((now() + make_interval(days => coalesce((g->>'codeDays')::int, 7))) at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),\r
      'origin', 'juego:' || p_game, 'createdAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')));\r
  end if;\r
  insert into public.records (shop_id, kind, id, data) values (s.id, 'inbox', 'in_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),\r
    jsonb_build_object('type', 'juego', 'game', p_game, 'prize', pz->>'id', 'code', v_code, 'contact', jsonb_build_object('name', left(coalesce(p_contact->>'name', ''), 80),\r
      'email', case when key like '%@%' then key else '' end, 'phone', case when key like '%@%' then '' else key end, 'marketing', coalesce((p_contact->>'marketing')::boolean, false)),\r
      'answer', left(coalesce(p_contact->>'answer', ''), 80), 'tag', left(coalesce(p_contact->>'tag', ''), 40), 'at', now()));\r
  return jsonb_build_object('code', v_code);\r
end $$;\r
\r
-- ---------- Público: reseñas, contactos y carritos (van a la bandeja del panel) ----------\r
create or replace function public.submit_inbox(p_slug text, p_type text, p_data jsonb) returns boolean\r
language plpgsql volatile security definer set search_path = public as $$\r
declare s public.shops; n int;\r
begin\r
  select * into s from public.shops where slug = lower(p_slug);\r
  if s.id is null then raise exception 'Tienda no encontrada'; end if;\r
  if p_type not in ('resena', 'checkout', 'contacto', 'evento') then raise exception 'Tipo no válido'; end if;\r
  if length(p_data::text) > 4000 then raise exception 'Mensaje demasiado largo'; end if;\r
  select count(*) into n from public.records where shop_id = s.id and kind = 'inbox' and created_at > now() - interval '1 hour' and data->>'type' = p_type;\r
  if n >= (case p_type when 'evento' then 2000 else 200 end) then return false; end if;\r
  if p_type = 'resena' and (coalesce((p_data->>'stars')::int, 0) not between 1 and 5 or length(btrim(coalesce(p_data->>'text', ''))) < 3) then raise exception 'Reseña incompleta'; end if;\r
  insert into public.records (shop_id, kind, id, data) values (s.id, 'inbox', 'in_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),\r
    p_data || jsonb_build_object('type', p_type, 'at', now()));\r
  return true;\r
end $$;\r
\r
-- ---------- Dueño: crear la tienda con sus datos iniciales ----------\r
create or replace function public.create_shop(p_slug text, p_name text, p_admin jsonb, p_public jsonb, p_inventory jsonb) returns uuid\r
language plpgsql volatile security invoker set search_path = public as $$\r
declare sid uuid; it jsonb;\r
begin\r
  if auth.uid() is null then raise exception 'Inicia sesión primero'; end if;\r
  insert into public.shops (slug, name, owner_id) values (lower(p_slug), p_name, auth.uid()) returning id into sid;\r
  insert into public.shop_admin (shop_id, data) values (sid, p_admin);\r
  insert into public.shop_public (shop_id, data) values (sid, p_public);\r
  for it in select value from jsonb_array_elements(coalesce(p_inventory, '[]')) loop\r
    insert into public.inventory (shop_id, product_id, variant_id, stock) values (sid, it->>'productId', coalesce(it->>'variantId', ''), greatest(0, (it->>'stock')::int))\r
      on conflict (shop_id, product_id, variant_id) do update set stock = excluded.stock;\r
  end loop;\r
  return sid;\r
end $$;\r
\r
-- ---------- Dueño: ajustar stock por diferencia (no pisa las ventas que entran mientras edita) ----------\r
create or replace function public.adjust_stock(p_shop uuid, p_items jsonb) returns jsonb\r
language plpgsql volatile security invoker set search_path = public as $$\r
declare it jsonb;\r
begin\r
  if not public.nx_is_owner(p_shop) then raise exception 'Sin permiso'; end if;\r
  for it in select value from jsonb_array_elements(p_items) loop\r
    insert into public.inventory as i (shop_id, product_id, variant_id, stock)\r
      values (p_shop, it->>'productId', coalesce(it->>'variantId', ''), greatest(0, coalesce((it->>'set')::int, (it->>'delta')::int)))\r
      on conflict (shop_id, product_id, variant_id) do update set stock = greatest(0, i.stock + (it->>'delta')::int);\r
  end loop;\r
  return (select coalesce(jsonb_object_agg(product_id || case when variant_id = '' then '' else '::' || variant_id end, stock), '{}') from public.inventory where shop_id = p_shop);\r
end $$;\r
\r
-- Quién puede llamar qué.\r
revoke execute on function public.get_storefront(text), public.quote_cart(text, jsonb, jsonb), public.place_order(text, jsonb, jsonb, jsonb),\r
  public.claim_prize(text, text, text, jsonb), public.submit_inbox(text, text, jsonb), public.create_shop(text, text, jsonb, jsonb, jsonb), public.nx_is_owner(uuid), public.adjust_stock(uuid, jsonb),\r
  public.nx_find_code(uuid, jsonb, text), public.nx_code_error(jsonb, jsonb, numeric, jsonb), public.nx_price(uuid, jsonb, jsonb, jsonb), public.nx_lines(jsonb, jsonb) from public, anon;\r
grant execute on function public.get_storefront(text), public.quote_cart(text, jsonb, jsonb), public.place_order(text, jsonb, jsonb, jsonb),\r
  public.claim_prize(text, text, text, jsonb), public.submit_inbox(text, text, jsonb) to anon, authenticated;\r
grant execute on function public.create_shop(text, text, jsonb, jsonb, jsonb), public.nx_is_owner(uuid), public.adjust_stock(uuid, jsonb) to authenticated;\r
grant execute on function public.nx_live(jsonb, timestamptz), public.nx_money(numeric), public.nx_phone(text), public.nx_same_person(jsonb, jsonb),\r
  public.nx_find_code(uuid, jsonb, text), public.nx_code_error(jsonb, jsonb, numeric, jsonb), public.nx_price(uuid, jsonb, jsonb, jsonb), public.nx_lines(jsonb, jsonb) to authenticated;\r
\r
-- Pedidos en tiempo real para el panel del dueño.\r
do $$ begin\r
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')\r
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'records') then\r
    alter publication supabase_realtime add table public.records;\r
  end if;\r
end $$;\r
\r
-- ── Fotos de productos (Supabase Storage) ─────────────────────────────────────\r
-- Carpeta pública «media»: cualquiera puede ver las fotos; solo el dueño sube o borra en la carpeta de su tienda\r
-- (la primera parte de la ruta es el id de la tienda). Se omite donde no existe Storage (pruebas locales).\r
do $$\r
begin\r
  if exists (select 1 from pg_namespace where nspname = 'storage') then\r
    execute $q$insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)\r
      values ('media', 'media', true, 5242880, array['image/webp', 'image/jpeg', 'image/png', 'image/gif'])\r
      on conflict (id) do nothing$q$;\r
    execute 'drop policy if exists nx_media_insert on storage.objects';\r
    execute 'drop policy if exists nx_media_delete on storage.objects';\r
    execute $q$create policy nx_media_insert on storage.objects for insert to authenticated\r
      with check (bucket_id = 'media' and public.nx_is_owner(((storage.foldername(name))[1])::uuid))$q$;\r
    execute $q$create policy nx_media_delete on storage.objects for delete to authenticated\r
      using (bucket_id = 'media' and public.nx_is_owner(((storage.foldername(name))[1])::uuid))$q$;\r
  end if;\r
end $$;\r
`;export{e as default};
