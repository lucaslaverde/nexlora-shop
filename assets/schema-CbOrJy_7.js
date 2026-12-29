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
-- ---------- Alcance y monto de una regla: traducción de lineIn() y ruleAmount() ----------\r
create or replace function public.nx_line_in(d jsonb, l jsonb) returns boolean\r
language sql immutable as $$\r
  select case coalesce(d->>'scope', 'todo')\r
    when 'productos' then coalesce(d->'targets', '[]') ? coalesce(l->>'productId', '')\r
    when 'colecciones' then coalesce(d->'targets', '[]') ? coalesce(l->>'collection', '')\r
      or exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(l->'collections') = 'array' then l->'collections' else '[]' end) c where coalesce(d->'targets', '[]') ? c)\r
    else true end;\r
$$;\r
\r
create or replace function public.nx_rule(d jsonb, lines jsonb, tier_lines jsonb, noncomb boolean) returns jsonb\r
language plpgsql immutable as $$\r
declare base numeric := 0; units int := 0; amt numeric := 0; need int; buy_n int; get_n int; free_n int;\r
begin\r
  select coalesce(sum((value->>'price')::numeric * (value->>'qty')::int - coalesce((tier_lines->>(value->>'key'))::numeric, 0)), 0), coalesce(sum((value->>'qty')::int), 0)\r
    into base, units from jsonb_array_elements(lines)\r
    where public.nx_line_in(d, value) and not (noncomb and coalesce((tier_lines->>(value->>'key'))::numeric, 0) <> 0);\r
  buy_n := coalesce(nullif(nullif(d->>'buyQty', ''), '0')::int, 1); get_n := coalesce(nullif(nullif(d->>'getQty', ''), '0')::int, 1);\r
  need := greatest(coalesce(nullif(d->>'minQty', '')::int, 0), case when d->>'type' = 'bxgy' then buy_n + get_n else 0 end);\r
  if units < need then return jsonb_build_object('amount', 0, 'units', units, 'need', need, 'base', base); end if;\r
  if d->>'type' = 'porcentaje' then amt := round(base * (d->>'value')::numeric / 100);\r
  elsif d->>'type' = 'fijo' then amt := least(base, (d->>'value')::numeric);\r
  elsif d->>'type' = 'bxgy' then\r
    free_n := (units / (buy_n + get_n)) * get_n;\r
    select coalesce(sum(pr), 0) into amt from (\r
      select (value->>'price')::numeric pr from jsonb_array_elements(lines) l, generate_series(1, (value->>'qty')::int)\r
      where public.nx_line_in(d, value) and not (noncomb and coalesce((tier_lines->>(value->>'key'))::numeric, 0) <> 0)\r
      order by 1 limit free_n) x;\r
    amt := least(base, round(amt * coalesce(nullif(d->>'value', '')::numeric, 100) / 100));\r
  end if;\r
  return jsonb_build_object('amount', amt, 'units', units, 'need', need, 'base', base);\r
end $$;\r
\r
-- ---------- Precio del carrito: traducción fiel de priceCart() ----------\r
-- lines: [{ key, price, collection, qty }]   opts: { code, department, method, contact }\r
-- ---------- Clases y combinaciones (gemelo de dClass() y combines() en pricing.js) ----------\r
-- Sin \`combinesWith\` el descuento se combina con todo, como antes.\r
create or replace function public.nx_class(d jsonb) returns text\r
language sql immutable as $$\r
  select case when d->>'type' = 'envio' then 'envio'\r
    when d->>'type' in ('escalonado', 'bxgy') or coalesce(d->>'scope', 'todo') <> 'todo' then 'producto' else 'pedido' end;\r
$$;\r
\r
\r
-- ---------- Descuentos con las reglas de Shopify (gemelo de priceCart en pricing.js) ----------\r
-- 1) Producto: cada línea se queda con el mejor. 2) Pedido: sobre lo ya rebajado; los % sobre la misma base, luego los fijos.\r
-- 3) Envío: uno solo. Dos descuentos se suman solo si los dos lo permiten. Máximo 5 códigos + 1 de envío.\r
create or replace function public.nx_combos(d jsonb) returns jsonb\r
language sql immutable as $$\r
  select case when jsonb_typeof(d->'combinesWith') = 'object' then d->'combinesWith'\r
    when d->>'type' = 'escalonado' then case when coalesce((d->>'combinable')::boolean, false)\r
      then '{"producto":true,"pedido":true,"envio":true}'::jsonb else '{"producto":false,"pedido":false,"envio":true}'::jsonb end\r
    else null end;\r
$$;\r
create or replace function public.nx_okwith(a jsonb, b jsonb) returns boolean\r
language sql immutable as $$\r
  select public.nx_combos(a) is null or coalesce((public.nx_combos(a)->>public.nx_class(b))::boolean, false);\r
$$;\r
create or replace function public.nx_combines(a jsonb, b jsonb) returns boolean\r
language sql immutable as $$\r
  select a is null or b is null or jsonb_typeof(a) <> 'object' or jsonb_typeof(b) <> 'object' or (public.nx_okwith(a, b) and public.nx_okwith(b, a));\r
$$;\r
-- ¿d se combina con todos los del conjunto (menos consigo mismo)?\r
create or replace function public.nx_combines_all(d jsonb, s jsonb) returns boolean\r
language sql immutable as $$\r
  select not exists (select 1 from jsonb_array_elements(s) x where (x.value->>'_i') is distinct from (d->>'_i') and not (public.nx_okwith(d, x.value) and public.nx_okwith(x.value, d)));\r
$$;\r
create or replace function public.nx_need(d jsonb) returns int\r
language sql immutable as $$\r
  select greatest(coalesce(nullif(d->>'minQty', '')::int, 0), case when d->>'type' = 'bxgy'\r
    then coalesce(nullif(nullif(d->>'buyQty', ''), '0')::int, 1) + coalesce(nullif(nullif(d->>'getQty', ''), '0')::int, 1) else 0 end);\r
$$;\r
\r
-- Descuento de producto: cuánto le quita a cada línea. { offs: {key: valor}, units, need, short }\r
create or replace function public.nx_prod_offs(d jsonb, lines jsonb) returns jsonb\r
language plpgsql immutable as $$\r
declare offs jsonb := '{}'; units int := 0; need int := public.nx_need(d); base numeric := 0; t jsonb; l jsonb;\r
  total numeric; lft numeric; v numeric; n int; i int := 0; buy_n int; get_n int; free_n int; mx int; minsub numeric := coalesce(nullif(d->>'minSubtotal', '')::numeric, 0);\r
begin\r
  if d->>'type' = 'escalonado' then\r
    select coalesce(sum((value->>'qty')::int), 0) into units from jsonb_array_elements(lines) where coalesce(d->'collections', '[]') ? (value->>'collection');\r
    if units > 0 then\r
      select value into t from jsonb_array_elements(coalesce(d->'tiers', '[]')) where (value->>'qty')::int <= units order by (value->>'qty')::int desc limit 1;\r
      if t is not null then\r
        for l in select value from jsonb_array_elements(lines) where coalesce(d->'collections', '[]') ? (value->>'collection') loop\r
          offs := offs || jsonb_build_object(l->>'key', round((l->>'price')::numeric * (l->>'qty')::int * (t->>'pct')::numeric / 100));\r
        end loop;\r
      end if;\r
    end if;\r
    return jsonb_build_object('offs', offs, 'units', units, 'need', 0, 'short', false);\r
  end if;\r
  select coalesce(sum((value->>'qty')::int), 0), coalesce(sum((value->>'price')::numeric * (value->>'qty')::int), 0), count(*)\r
    into units, base, n from jsonb_array_elements(lines) where public.nx_line_in(d, value);\r
  if units < need or units = 0 or base < minsub then\r
    return jsonb_build_object('offs', offs, 'units', units, 'need', need, 'short', base < minsub);\r
  end if;\r
  if d->>'type' = 'porcentaje' then\r
    for l in select value from jsonb_array_elements(lines) where public.nx_line_in(d, value) loop\r
      offs := offs || jsonb_build_object(l->>'key', round((l->>'price')::numeric * (l->>'qty')::int * (d->>'value')::numeric / 100));\r
    end loop;\r
  elsif d->>'type' = 'fijo' then\r
    if coalesce((d->>'perItem')::boolean, false) then\r
      for l in select value from jsonb_array_elements(lines) where public.nx_line_in(d, value) loop\r
        offs := offs || jsonb_build_object(l->>'key', least((l->>'price')::numeric, coalesce(nullif(d->>'value', '')::numeric, 0)) * (l->>'qty')::int);\r
      end loop;\r
    else\r
      total := least(base, coalesce(nullif(d->>'value', '')::numeric, 0)); lft := total;\r
      for l in select value from jsonb_array_elements(lines) with ordinality x(value, o) where public.nx_line_in(d, value) order by o loop\r
        i := i + 1;\r
        v := case when i = n then lft else round(total * (l->>'price')::numeric * (l->>'qty')::int / base) end;\r
        offs := offs || jsonb_build_object(l->>'key', v); lft := lft - v;\r
      end loop;\r
    end if;\r
  elsif d->>'type' = 'bxgy' then\r
    buy_n := coalesce(nullif(nullif(d->>'buyQty', ''), '0')::int, 1); get_n := coalesce(nullif(nullif(d->>'getQty', ''), '0')::int, 1);\r
    free_n := (units / (buy_n + get_n)) * get_n;\r
    mx := coalesce(nullif(d->>'maxUses', '')::int, 0);\r
    if mx > 0 then free_n := least(free_n, mx * get_n); end if;\r
    select coalesce(jsonb_object_agg(k, round(s * coalesce(nullif(d->>'value', '')::numeric, 100) / 100)), '{}') into offs from (\r
      select k, sum(pr) s from (\r
        select x.value->>'key' k, (x.value->>'price')::numeric pr from jsonb_array_elements(lines) with ordinality x(value, o), generate_series(1, (x.value->>'qty')::int)\r
        where public.nx_line_in(d, x.value) order by (x.value->>'price')::numeric, x.o limit free_n) u group by k) g;\r
  end if;\r
  return jsonb_build_object('offs', offs, 'units', units, 'need', need, 'short', false);\r
end $$;\r
\r
-- Valor de un conjunto (sin envío): { total, product, lineOff, lineWin (índice _i), amounts: {_i: valor} }\r
create or replace function public.nx_value(s jsonb, lines jsonb, subtotal numeric) returns jsonb\r
language plpgsql immutable as $$\r
declare d jsonb; r jsonb; l jsonb; line_off jsonb := '{}'; line_win jsonb := '{}'; amounts jsonb := '{}'; k text; v numeric; product numeric := 0;\r
  base numeric; lft numeric; units int;\r
begin\r
  for d in select value from jsonb_array_elements(s) loop amounts := amounts || jsonb_build_object(d->>'_i', 0); end loop;\r
  for d in select value from jsonb_array_elements(s) with ordinality x(value, o) where public.nx_class(value) = 'producto' order by o loop\r
    r := public.nx_prod_offs(d, lines);\r
    for l in select value from jsonb_array_elements(lines) loop\r
      k := l->>'key';\r
      v := least((l->>'price')::numeric * (l->>'qty')::int, coalesce((r->'offs'->>k)::numeric, 0));\r
      if v > coalesce((line_off->>k)::numeric, 0) then line_off := line_off || jsonb_build_object(k, v); line_win := line_win || jsonb_build_object(k, d->>'_i'); end if;\r
    end loop;\r
  end loop;\r
  for k, v in select key, value::numeric from jsonb_each_text(line_off) loop\r
    product := product + v;\r
    amounts := amounts || jsonb_build_object(line_win->>k, (amounts->>(line_win->>k))::numeric + v);\r
  end loop;\r
  base := subtotal - product; lft := base;\r
  select coalesce(sum((value->>'qty')::int), 0) into units from jsonb_array_elements(lines);\r
  for d in select value from jsonb_array_elements(s) with ordinality x(value, o)\r
      where public.nx_class(value) = 'pedido' and units >= public.nx_need(value) and subtotal >= coalesce(nullif(value->>'minSubtotal', '')::numeric, 0)\r
      order by case when value->>'type' = 'porcentaje' then 0 else 1 end, o loop\r
    v := case when d->>'type' = 'porcentaje' then round(base * (d->>'value')::numeric / 100) else coalesce(nullif(d->>'value', '')::numeric, 0) end;\r
    v := greatest(0, least(v, lft)); lft := lft - v;\r
    amounts := amounts || jsonb_build_object(d->>'_i', v);\r
  end loop;\r
  return jsonb_build_object('total', subtotal - lft, 'product', product, 'lineOff', line_off, 'lineWin', line_win, 'amounts', amounts);\r
end $$;\r
\r
create or replace function public.nx_price(p_shop uuid, doc jsonb, lines jsonb, opts jsonb) returns jsonb\r
language plpgsql stable set search_path = public as $$\r
declare\r
  subtotal numeric := 0; autos jsonb := '[]'; sset jsonb := '[]'; d jsonb; x jsonb; r jsonb; v jsonb; vs jsonb; i int := 0; solo numeric;\r
  k text; err text; code_errors jsonb := '{}'; first_err text; codes text[] := '{}'; ship_code jsonb; ncodes int := 0; miss int;\r
  clash jsonb; clash_code jsonb; rest jsonb; seen text[] := '{}';\r
  tier_lines jsonb := '{}'; tier_disc numeric := 0; auto_disc numeric := 0; code_disc numeric := 0; auto jsonb; okcodes jsonb := '[]'; autos_out jsonb := '[]';\r
  sh jsonb; zone jsonb; rr jsonb; ship numeric := 0; after numeric; total numeric; free_ship boolean := false; code_note text := '';\r
  c jsonb; cod_ok boolean := true; cod_why text; dep text := coalesce(opts->>'department', '');\r
  auto_ship jsonb; cod_fee numeric := 0;\r
begin\r
  select coalesce(sum((value->>'price')::numeric * (value->>'qty')::int), 0) into subtotal from jsonb_array_elements(lines);\r
  -- 1) Automáticos: escalonados y promociones vivas, del que más ahorra al que menos.\r
  for d in select value from jsonb_array_elements(coalesce(doc->'discounts', '[]')) with ordinality x(value, o)\r
      where (value->>'type' = 'escalonado' or (coalesce((value->>'auto')::boolean, false) and value->>'type' in ('porcentaje', 'fijo', 'bxgy'))) and public.nx_live(value, now())\r
      order by case when value->>'type' = 'escalonado' then 0 else 1 end, o loop\r
    if d->>'type' <> 'escalonado' and coalesce(nullif(d->>'limit', '')::int, 0) > 0 and greatest(coalesce((d->>'uses')::int, 0),\r
         coalesce((select cc.uses from public.codes cc where cc.shop_id = p_shop and cc.code = 'AUTO:' || (d->>'id')), 0)) >= (d->>'limit')::int then continue; end if;\r
    i := i + 1; d := d || jsonb_build_object('_i', i, '_auto', true);\r
    autos := autos || jsonb_build_array(d || jsonb_build_object('_solo', (public.nx_value(jsonb_build_array(d), lines, subtotal)->>'total')::numeric));\r
  end loop;\r
  for d in select value from jsonb_array_elements(autos) with ordinality x(value, o) order by (value->>'_solo')::numeric desc, o loop\r
    if (d->>'_solo')::numeric > 0 and public.nx_combines_all(d, sset) then sset := sset || jsonb_build_array(d - '_solo'); end if;\r
  end loop;\r
  -- 2) Códigos, en el orden en que se escribieron.\r
  select coalesce(array_agg(u order by o), '{}') into codes from (\r
    select u, min(o) o from (select left(upper(btrim(t)), 40) u, o from (\r
      select value t, o from jsonb_array_elements_text(case when jsonb_typeof(opts->'codes') = 'array' then opts->'codes' else '[]' end) with ordinality a(value, o)\r
      union all select t, 1000 + o from unnest(string_to_array(left(coalesce(opts->>'code', ''), 1000), ',')) with ordinality b(t, o)) z) y\r
    where u <> '' group by u) w;\r
  -- Tope de códigos revisados por intento (válidos o no) y de largo: no sirve para adivinar códigos en masa.\r
  codes := codes[1:10]; -- (ya recortados a 40 antes de quitar repetidos, igual que la tienda)\r
  foreach k in array codes loop\r
    d := public.nx_find_code(p_shop, doc, k);\r
    err := public.nx_code_error(doc, d, subtotal, opts->'contact');\r
    -- Dos textos que llevan al mismo descuento cuentan una sola vez.\r
    if err is null and d->>'id' = any(seen) then err := 'Este descuento ya está aplicado'; end if;\r
    if d is not null then seen := seen || (d->>'id'); end if;\r
    if err is null and coalesce((d->>'once')::boolean, false) and p_shop is not null and opts->'contact' is not null\r
       and exists (select 1 from public.records o where o.shop_id = p_shop and o.kind = 'orders' and coalesce(o.data->>'payment', '') <> 'cancelado'\r
                   and (upper(d->>'code') = any(string_to_array(upper(coalesce(o.data->>'code', '')), ',')) or coalesce(o.data->'codes', '[]') ? upper(d->>'code'))\r
                   and public.nx_same_person(o.data->'customer', opts->'contact')) then\r
      err := 'Ya usaste este código';\r
    end if;\r
    if err is null and d->>'type' <> 'envio' then ncodes := ncodes + 1; if ncodes > 5 then err := 'Puedes usar máximo 5 códigos de descuento'; end if; end if;\r
    if err is null and d->>'type' = 'envio' and ship_code is not null then err := 'Solo se puede usar un código de envío gratis'; end if;\r
    if err is null and d->>'type' <> 'envio' then\r
      if public.nx_class(d) = 'producto' then r := public.nx_prod_offs(d, lines);\r
      else select jsonb_build_object('units', coalesce(sum((value->>'qty')::int), 0), 'need', public.nx_need(d), 'short', false) into r from jsonb_array_elements(lines); end if;\r
      if (r->>'units')::int < (r->>'need')::int then\r
        miss := (r->>'need')::int - (r->>'units')::int;\r
        err := 'Te faltan ' || miss || ' producto' || case when miss = 1 then '' else 's' end || ' para usar este código';\r
      elsif public.nx_class(d) = 'producto' and (r->>'short')::boolean then\r
        err := 'Mínimo de compra ' || public.nx_money((d->>'minSubtotal')::numeric) || ' en los productos de la promoción';\r
      end if;\r
    end if;\r
    if err is null then\r
      i := i + 1; d := d || jsonb_build_object('_i', i, '_code', k);\r
      select coalesce(jsonb_agg(value order by o), '[]') into clash from jsonb_array_elements(sset) with ordinality x(value, o) where not (public.nx_okwith(d, value) and public.nx_okwith(value, d));\r
      if d->>'type' <> 'envio' then\r
        if jsonb_array_length(clash) > 0 then\r
          select value into clash_code from jsonb_array_elements(clash) where not coalesce((value->>'_auto')::boolean, false) limit 1;\r
          select coalesce(jsonb_agg(value order by o), '[]') into rest from jsonb_array_elements(sset) with ordinality x(value, o) where not (clash @> jsonb_build_array(value));\r
          if clash_code is null and (public.nx_value(rest || jsonb_build_array(d), lines, subtotal)->>'total')::numeric > (public.nx_value(sset, lines, subtotal)->>'total')::numeric then\r
            sset := rest || jsonb_build_array(d);\r
          elsif clash_code is not null then err := 'Este código no se combina con ' || (clash_code->>'code') || '.';\r
          else err := 'Este código no se combina con «' || coalesce(nullif(clash->0->>'title', ''), clash->0->>'code') || '», que ya está aplicada.'; end if;\r
          clash_code := null;\r
        else sset := sset || jsonb_build_array(d); end if;\r
      else\r
        if jsonb_array_length(clash) > 0 then err := 'Ya tienes una mejor combinación: este código no se combina con «' || coalesce(nullif(clash->0->>'title', ''), clash->0->>'code') || '».';\r
        else ship_code := d; end if;\r
      end if;\r
    end if;\r
    if err is not null then code_errors := code_errors || jsonb_build_object(k, err); if first_err is null then first_err := err; end if; end if;\r
  end loop;\r
  -- El envío gratis se revisa al final contra todo lo puesto: si no se combina, gana el de producto o pedido.\r
  if ship_code is not null and not public.nx_combines_all(ship_code, sset) then\r
    select value into clash from jsonb_array_elements(sset) x where not (public.nx_okwith(ship_code, x.value) and public.nx_okwith(x.value, ship_code)) limit 1;\r
    code_errors := code_errors || jsonb_build_object(ship_code->>'_code', 'Ya tienes una mejor combinación: este código no se combina con «' || coalesce(nullif(clash->>'title', ''), clash->>'code') || '».');\r
    ship_code := null;\r
    select e into first_err from unnest(codes) with ordinality u(k, o), lateral (select code_errors->>u.k e) z where e is not null order by o limit 1;\r
  end if;\r
  -- Valor final y reparto.\r
  vs := public.nx_value(sset, lines, subtotal);\r
  select coalesce(jsonb_object_agg(key, (vs->'lineOff'->>key)::numeric), '{}') into tier_lines from jsonb_each_text(vs->'lineWin') w\r
    where exists (select 1 from jsonb_array_elements(sset) x where x.value->>'_i' = w.value and x.value->>'type' = 'escalonado');\r
  for d in select value from jsonb_array_elements(sset) loop\r
    if d->>'type' = 'escalonado' then tier_disc := tier_disc + (vs->'amounts'->>(d->>'_i'))::numeric;\r
    elsif coalesce((d->>'_auto')::boolean, false) then auto_disc := auto_disc + (vs->'amounts'->>(d->>'_i'))::numeric;\r
      autos_out := autos_out || jsonb_build_array(jsonb_build_object('id', d->>'id', 'title', coalesce(d->>'title', ''), 'amount', (vs->'amounts'->>(d->>'_i'))::numeric));\r
    else code_disc := code_disc + (vs->'amounts'->>(d->>'_i'))::numeric; okcodes := okcodes || jsonb_build_array(d - '_i' - '_code' - '_auto');\r
      if (vs->'amounts'->>(d->>'_i'))::numeric = 0 then code_note := 'Este código no aplica a productos que ya tienen un descuento mejor.'; end if;\r
    end if;\r
  end loop;\r
  select value into auto from jsonb_array_elements(sset) with ordinality x(value, o)\r
    where coalesce((value->>'_auto')::boolean, false) and value->>'type' <> 'escalonado' and (vs->'amounts'->>(value->>'_i'))::numeric > 0\r
    order by (vs->'amounts'->>(value->>'_i'))::numeric desc, o limit 1;\r
  if ship_code is not null then okcodes := okcodes || jsonb_build_array(ship_code - '_i' - '_code' - '_auto'); free_ship := true; end if;\r
  after := subtotal - (vs->>'total')::numeric;\r
  -- 3) Envío gratis automático que se combine con todo lo puesto.\r
  if not free_ship and coalesce(opts->>'method', 'envio') <> 'recoger' then\r
    select value into auto_ship from jsonb_array_elements(coalesce(doc->'discounts', '[]'))\r
      where coalesce((value->>'auto')::boolean, false) and value->>'type' = 'envio' and public.nx_live(value, now())\r
        and after >= coalesce(nullif(value->>'minSubtotal', '')::numeric, 0)\r
        and not (coalesce(nullif(value->>'limit', '')::int, 0) > 0 and coalesce((value->>'uses')::int, 0) >= (value->>'limit')::int)\r
        and (jsonb_typeof(value->'shipDepartments') is distinct from 'array' or jsonb_array_length(value->'shipDepartments') = 0 or value->'shipDepartments' ? dep)\r
        and public.nx_combines_all(value, sset)\r
      limit 1;\r
    if auto_ship is not null then free_ship := true; end if;\r
  end if;\r
  -- 4) Envío por departamento.\r
  sh := doc->'settings'->'shipping';\r
  if sh is null or jsonb_typeof(sh) <> 'object' then\r
    rr := doc->'settings'->'shippingRates'->0;\r
    ship := case when rr is null then 0 when coalesce(nullif(rr->>'freeFrom', '')::numeric, 0) > 0 and after >= (rr->>'freeFrom')::numeric then 0 else coalesce((rr->>'price')::numeric, 0) end;\r
  elsif opts->>'method' = 'recoger' and coalesce((sh->'pickup'->>'enabled')::boolean, false) then ship := 0;\r
  else\r
    select value into zone from jsonb_array_elements(coalesce(sh->'zones', '[]')) where coalesce(value->'departments', '[]') ? dep limit 1;\r
    ship := case when zone is not null then coalesce((zone->>'price')::numeric, 0) else coalesce((sh->>'restPrice')::numeric, 0) end;\r
    if coalesce(nullif(sh->>'freeFrom', '')::numeric, 0) > 0 and after >= (sh->>'freeFrom')::numeric and not coalesce((zone->>'noFree')::boolean, false) then ship := 0; end if;\r
  end if;\r
  if free_ship then ship := 0; end if;\r
  total := greatest(0, after + ship);\r
  -- 5) Contra entrega.\r
  c := doc->'settings'->'cod';\r
  if c is null or not coalesce((c->>'enabled')::boolean, false) then cod_ok := false; cod_why := 'La tienda no ofrece pago contra entrega.';\r
  elsif dep <> '' and coalesce(c->'blockedDepartments', '[]') ? dep then cod_ok := false; cod_why := 'No hay pago contra entrega en ' || dep || '.';\r
  elsif coalesce(nullif(c->>'maxTotal', '')::numeric, 0) > 0 and total > (c->>'maxTotal')::numeric then cod_ok := false; cod_why := 'Contra entrega solo hasta ' || public.nx_money((c->>'maxTotal')::numeric) || '.';\r
  elsif coalesce(nullif(c->>'minTotal', '')::numeric, 0) > 0 and total < (c->>'minTotal')::numeric then cod_ok := false; cod_why := 'Contra entrega desde ' || public.nx_money((c->>'minTotal')::numeric) || '.';\r
  end if;\r
  if cod_ok and opts->>'pay' = 'contraentrega' then cod_fee := greatest(0, coalesce(nullif(c->>'fee', '')::numeric, 0)); total := total + cod_fee; end if;\r
  return jsonb_build_object('subtotal', subtotal, 'tierDiscount', tier_disc, 'tierLines', tier_lines, 'codeDiscount', code_disc,\r
    'autoDiscount', auto_disc, 'auto', case when auto is null then null else jsonb_build_object('id', auto->>'id', 'title', coalesce(auto->>'title', '')) end,\r
    'autos', autos_out, 'code', okcodes->0, 'codes', okcodes, 'codeErrors', code_errors,\r
    'codeError', first_err, 'codeNote', code_note, 'shipping', ship, 'total', total, 'discount', tier_disc + auto_disc + code_disc,\r
    'autoShip', case when auto_ship is null then null else jsonb_build_object('id', auto_ship->>'id', 'title', coalesce(auto_ship->>'title', '')) end,\r
    'codFee', cod_fee,\r
    'cod', jsonb_build_object('ok', cod_ok, 'why', cod_why, 'fee', case when cod_ok then greatest(0, coalesce(nullif(c->>'fee', '')::numeric, 0)) else 0 end));\r
end $$;\r
\r
-- ---------- Cola de impresión ----------\r
-- Horas que faltan por imprimir: pedidos de los últimos 60 días que siguen «sin preparar»\r
-- (horas de la variante, o del producto; si no hay, gramos / velocidad). Solo sale el total.\r
create or replace function public.nx_queue_hours(p_shop uuid) returns numeric\r
language sql stable security definer set search_path = public as $$\r
  with doc as (select data from public.shop_admin where shop_id = p_shop),\r
  prods as (select value p from doc, jsonb_array_elements(coalesce(doc.data->'products', '[]'))),\r
  gph as (select greatest(1, coalesce(nullif(doc.data->'settings'->'print3d'->>'gramsPerHour', '')::numeric, 12)) g from doc)\r
  select coalesce(round(sum((it->>'qty')::int * coalesce(\r
      nullif(v.value->'print'->>'hours', '')::numeric, nullif(pp.p->'print'->>'hours', '')::numeric,\r
      coalesce(nullif(v.value->'print'->>'grams', '')::numeric, nullif(pp.p->'print'->>'grams', '')::numeric, 0) / (select g from gph))), 1), 0)\r
  from public.records r\r
  cross join lateral jsonb_array_elements(coalesce(r.data->'items', '[]')) it\r
  join prods pp on pp.p->>'id' = it->>'productId'\r
  left join lateral (select value from jsonb_array_elements(coalesce(pp.p->'variants', '[]')) where value->>'id' = it->>'variantId' limit 1) v on true\r
  where r.shop_id = p_shop and r.kind = 'orders' and r.created_at > now() - interval '60 days'\r
    and coalesce(r.data->>'fulfillment', 'sin preparar') = 'sin preparar' and coalesce(pp.p->>'physical', 'true') <> 'false'\r
$$;\r
\r
-- ---------- Público: leer la tienda ----------\r
create or replace function public.get_storefront(p_slug text) returns jsonb\r
language plpgsql stable security definer set search_path = public as $$\r
declare s public.shops; pub jsonb; inv jsonb; q numeric;\r
begin\r
  select * into s from public.shops where slug = lower(p_slug);\r
  if s.id is null then return null; end if;\r
  select data into pub from public.shop_public where shop_id = s.id;\r
  select coalesce(jsonb_object_agg(product_id || case when variant_id = '' then '' else '::' || variant_id end, stock), '{}') into inv from public.inventory where shop_id = s.id;\r
  q := public.nx_queue_hours(s.id);\r
  return jsonb_build_object('shop', jsonb_build_object('id', s.id, 'slug', s.slug, 'name', s.name), 'data', pub, 'stock', inv, 'queue', q);\r
end $$;\r
\r
-- ---------- Público: precio en vivo (para que el checkout muestre lo mismo que se cobrará) ----------\r
create or replace function public.quote_cart(p_slug text, p_items jsonb, p_opts jsonb) returns jsonb\r
language plpgsql stable security definer set search_path = public as $$\r
declare s public.shops; doc jsonb; lines jsonb; pr jsonb;\r
begin\r
  select * into s from public.shops where slug = lower(p_slug);\r
  if s.id is null then raise exception 'Tienda no encontrada'; end if;\r
  select data into doc from public.shop_admin where shop_id = s.id;\r
  lines := public.nx_lines(doc, p_items);\r
  pr := public.nx_price(s.id, doc, lines, p_opts);\r
  -- Al público solo van los nombres de los códigos aplicados, no su configuración.\r
  return (pr - 'code' - 'codes' - 'tierLines') || jsonb_build_object('codes', (select coalesce(jsonb_agg(upper(value->>'code')), '[]') from jsonb_array_elements(coalesce(pr->'codes', '[]'))));\r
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
        'price', coalesce((v->>'price')::numeric, (p->>'price')::numeric), 'collection', p->>'collection', 'collections', coalesce(p->'collections', '[]'),\r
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
  pay text := coalesce(p_opts->>'pay', 'transferencia'); recent int; k text; used int; ad jsonb; cd jsonb;\r
begin\r
  select * into s from public.shops where slug = lower(p_slug);\r
  if s.id is null then raise exception 'Tienda no encontrada'; end if;\r
  -- Datos del cliente.\r
  if length(btrim(coalesce(p_customer->>'name', ''))) not between 2 and 80 then raise exception 'Escribe tu nombre'; end if;\r
  if coalesce(p_customer->>'email', '') !~ '^\\S+@\\S+\\.\\S+$' and length(public.nx_phone(p_customer->>'phone')) < 10 then raise exception 'Escribe un correo o un celular válido'; end if;\r
  if length(coalesce(p_customer->>'address', '')) > 200 or length(coalesce(p_customer->>'city', '')) > 80 or length(coalesce(p_opts->>'notes', '')) > 500 then raise exception 'Algún dato es demasiado largo'; end if;\r
  if pay not in ('contraentrega', 'transferencia', 'whatsapp', 'wompi') then raise exception 'Método de pago no válido'; end if;\r
  if pay = 'wompi' and not public.nx_wompi_ready(s.id) then raise exception 'El pago en línea no está disponible en este momento. Elige otro método.'; end if;\r
  if not coalesce((p_opts->>'terms')::boolean, false) then raise exception 'Para comprar debes aceptar los términos y la política de datos'; end if;\r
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
  pr := public.nx_price(s.id, doc, lines, jsonb_build_object('code', p_opts->>'code', 'codes', p_opts->'codes', 'department', p_customer->>'department', 'method', p_opts->>'method', 'contact', contact, 'pay', pay));\r
  if pr->>'codeError' is not null then raise exception '%', pr->>'codeError'; end if;\r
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
  -- Uso de cada código (con su límite).\r
  for cd in select value from jsonb_array_elements(coalesce(pr->'codes', '[]')) loop\r
    k := upper(cd->>'code');\r
    insert into public.codes (shop_id, code, uses) values (s.id, k, coalesce((cd->>'uses')::int, 0) + 1)\r
      on conflict (shop_id, code) do update set uses = greatest(public.codes.uses, coalesce((cd->>'uses')::int, 0)) + 1\r
      returning uses into used;\r
    if coalesce(nullif(cd->>'limit', '')::int, 0) > 0 and used > (cd->>'limit')::int then raise exception 'Este código ya se usó'; end if;\r
  end loop;\r
  -- Uso de cada promoción automática (con el mismo control de límite).\r
  for cd in select value from jsonb_array_elements(coalesce(pr->'autos', '[]')) where coalesce(value->>'id', '') <> '' loop\r
    select value into ad from jsonb_array_elements(coalesce(doc->'discounts', '[]')) where value->>'id' = cd->>'id' limit 1;\r
    insert into public.codes (shop_id, code, uses) values (s.id, 'AUTO:' || (cd->>'id'), coalesce((ad->>'uses')::int, 0) + 1)\r
      on conflict (shop_id, code) do update set uses = greatest(public.codes.uses, coalesce((ad->>'uses')::int, 0)) + 1\r
      returning uses into used;\r
    if coalesce(nullif(ad->>'limit', '')::int, 0) > 0 and used > (ad->>'limit')::int then raise exception 'Esta promoción ya se agotó. Vuelve a cargar el carrito.'; end if;\r
  end loop;\r
\r
  update public.shops set order_seq = greatest(order_seq,\r
    coalesce((select max((r.data->>'number')::int) from public.records r where r.shop_id = s.id and r.kind = 'orders'), 0)) + 1\r
    where id = s.id returning order_seq into num;\r
  oid := 'o_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);\r
  ord := jsonb_build_object(\r
    'id', oid, 'number', num, 'pending', true, 'customerId', null, 'token', substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),\r
    'customer', jsonb_build_object('name', btrim(p_customer->>'name'), 'email', lower(btrim(coalesce(p_customer->>'email', ''))), 'phone', coalesce(p_customer->>'phone', ''), 'city', coalesce(p_customer->>'city', '')),\r
    'items', (select jsonb_agg(jsonb_build_object('productId', value->>'productId', 'variantId', value->>'variantId', 'title', value->>'title', 'price', (value->>'price')::numeric,\r
              'qty', (value->>'qty')::int, 'image', value->>'image', 'tierOff', coalesce((pr->'tierLines'->>(value->>'key'))::numeric, 0))) from jsonb_array_elements(lines)),\r
    'subtotal', pr->'subtotal', 'shipping', pr->'shipping', 'discount', pr->'discount', 'tierDiscount', pr->'tierDiscount', 'autoDiscount', pr->'autoDiscount', 'autoId', pr->'auto'->>'id', 'autoTitle', coalesce(pr->'auto'->>'title', ''), 'codeDiscount', pr->'codeDiscount', 'total', pr->'total',\r
    'codFee', coalesce(pr->'codFee', '0'::jsonb), 'autoShipId', pr->'autoShip'->>'id', 'autoShipTitle', coalesce(pr->'autoShip'->>'title', ''),\r
    'payment', 'pendiente', 'fulfillment', 'sin preparar', 'channel', case when pay = 'whatsapp' then 'WhatsApp' else 'Tienda online' end,\r
    'createdAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),\r
    'department', p_customer->>'department', 'city', p_customer->>'city', 'address', p_customer->>'address', 'method', coalesce(p_opts->>'method', 'envio'),\r
    'paymentMethod', pay, 'codStatus', case when pay = 'contraentrega' then 'por-confirmar' else null end,\r
    'code', coalesce((select string_agg(upper(value->>'code'), ',') from jsonb_array_elements(coalesce(pr->'codes', '[]'))), ''), 'codes', (select coalesce(jsonb_agg(upper(value->>'code')), '[]') from jsonb_array_elements(coalesce(pr->'codes', '[]'))), 'autos', coalesce(pr->'autos', '[]'), 'notes', coalesce(p_opts->>'notes', ''), 'utm', p_opts->'utm',\r
    'consent', jsonb_build_object('terms', true, 'termsVersion', left(coalesce(p_opts->>'termsVersion', ''), 20), 'marketingWa', coalesce((p_customer->>'whatsappOk')::boolean, false), 'marketingEmail', coalesce((p_customer->>'marketing')::boolean, false),\r
      'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')));\r
  insert into public.records (shop_id, kind, id, data) values (s.id, 'orders', oid, ord);\r
  return jsonb_build_object('id', oid, 'number', num, 'token', ord->>'token', 'total', pr->'total', 'subtotal', pr->'subtotal', 'shipping', pr->'shipping', 'discount', pr->'discount');\r
end $$;\r
\r
-- ---------- Público: juegos con premio (el servidor elige el premio, 22/12/2026) ----------\r
create table if not exists public.game_plays (\r
  id text primary key,\r
  shop_id uuid not null references public.shops(id) on delete cascade,\r
  game text not null,\r
  prize text not null,\r
  phone text not null default '',\r
  email text not null default '',\r
  code text,\r
  created_at timestamptz not null default now(),\r
  claimed_at timestamptz\r
);\r
alter table public.game_plays add column if not exists ip text not null default '';\r
create index if not exists game_plays_phone_idx on public.game_plays (shop_id, game, phone) where phone <> '';\r
create index if not exists game_plays_email_idx on public.game_plays (shop_id, game, email) where email <> '';\r
create index if not exists game_plays_time_idx on public.game_plays (shop_id, created_at);\r
alter table public.game_plays enable row level security;\r
revoke all on public.game_plays from anon, authenticated;\r
grant select on public.game_plays to authenticated;\r
drop policy if exists game_plays_owner on public.game_plays;\r
create policy game_plays_owner on public.game_plays for select to authenticated using (public.nx_is_owner(shop_id));\r
\r
-- Premio al azar según el peso de cada uno.\r
create or replace function public.nx_pick_prize(g jsonb) returns jsonb\r
language plpgsql volatile set search_path = public as $$\r
declare total numeric; r numeric; p jsonb;\r
begin\r
  select coalesce(sum(greatest(0, coalesce((value->>'weight')::numeric, 0))), 0) into total from jsonb_array_elements(coalesce(g->'prizes', '[]'));\r
  if total <= 0 then return (select value from jsonb_array_elements(coalesce(g->'prizes', '[]')) limit 1); end if;\r
  r := random() * total;\r
  for p in select value from jsonb_array_elements(g->'prizes') loop\r
    r := r - greatest(0, coalesce((p->>'weight')::numeric, 0));\r
    if r < 0 then return p; end if;\r
  end loop;\r
  return (select value from jsonb_array_elements(g->'prizes') offset jsonb_array_length(g->'prizes') - 1 limit 1);\r
end $$;\r
\r
-- Juego activo de la tienda.\r
create or replace function public.nx_active_game(p_shop uuid, p_game text) returns jsonb\r
language sql stable security definer set search_path = public as $$\r
  select value from public.shop_admin a, jsonb_array_elements(coalesce(a.data->'games', '[]'))\r
  where a.shop_id = p_shop and value->>'id' = p_game and coalesce((value->>'active')::boolean, false) limit 1 $$;\r
\r
-- Ya jugó (por celular o por correo): devuelve su premio y su código.\r
create or replace function public.nx_prev_play(p_shop uuid, p_game text, ph text, em text) returns jsonb\r
language plpgsql stable security definer set search_path = public as $$\r
declare gp public.game_plays; prev jsonb;\r
begin\r
  select * into gp from public.game_plays where shop_id = p_shop and game = p_game and claimed_at is not null\r
    and ((ph <> '' and phone = ph) or (em <> '' and email = em)) order by claimed_at limit 1;\r
  if gp.id is not null then return jsonb_build_object('prize', gp.prize, 'code', gp.code, 'again', true); end if;\r
  -- Ganadores de antes del 22/12 (solo tenían código).\r
  select c.data into prev from public.codes c where c.shop_id = p_shop and c.data->>'origin' = 'juego:' || p_game\r
    and c.data->>'contactKey' in (nullif(ph, ''), nullif(em, '')) limit 1;\r
  if prev is not null then return jsonb_build_object('prize', null, 'code', prev->>'code', 'again', true); end if;\r
  return null;\r
end $$;\r
\r
-- Cobra una jugada: emite el código (personal, 1 uso, con vencimiento) y manda el lead a la bandeja.\r
create or replace function public.nx_settle_play(p_shop uuid, g jsonb, p_play text, ph text, em text, p_contact jsonb) returns jsonb\r
language plpgsql volatile security definer set search_path = public as $$\r
declare gp public.game_plays; pz jsonb; key text := coalesce(nullif(ph, ''), em); v_code text; letters text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; n int;\r
begin\r
  select count(*) into n from public.records where shop_id = p_shop and kind = 'inbox' and created_at > now() - interval '1 hour' and data->>'type' = 'juego';\r
  if n >= 300 then raise exception 'Intenta más tarde'; end if;\r
  select * into gp from public.game_plays where id = p_play;\r
  select value into pz from jsonb_array_elements(g->'prizes') where value->>'id' = gp.prize limit 1;\r
  if pz is null then raise exception 'Premio no válido'; end if;\r
  if pz->>'kind' in ('porcentaje', 'fijo', 'envio') then\r
    loop\r
      v_code := 'GANA-' || (select string_agg(substr(letters, 1 + floor(random() * length(letters))::int, 1), '') from generate_series(1, 5));\r
      exit when not exists (select 1 from public.codes c where c.shop_id = p_shop and c.code = v_code);\r
    end loop;\r
    insert into public.codes (shop_id, code, data) values (p_shop, v_code, jsonb_build_object('id', 'd_' || lower(v_code), 'code', v_code, 'type', pz->>'kind', 'value', coalesce((pz->>'value')::numeric, 0),\r
      'minSubtotal', coalesce((g->>'minSubtotal')::numeric, 0), 'uses', 0, 'limit', 1, 'active', true, 'personal', true, 'contactKey', key,\r
      'endsAt', to_char((now() + make_interval(days => coalesce((g->>'codeDays')::int, 7))) at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),\r
      'origin', 'juego:' || (g->>'id'), 'createdAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')));\r
  end if;\r
  update public.game_plays set phone = ph, email = em, code = v_code, claimed_at = now() where id = p_play;\r
  insert into public.records (shop_id, kind, id, data) values (p_shop, 'inbox', 'in_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),\r
    jsonb_build_object('type', 'juego', 'game', g->>'id', 'prize', pz->>'id', 'code', v_code, 'contact', jsonb_build_object('name', left(coalesce(p_contact->>'name', ''), 80),\r
      'email', em, 'phone', ph, 'birthday', left(coalesce(p_contact->>'birthday', ''), 10), 'marketing', coalesce((p_contact->>'marketing')::boolean, false)),\r
      'answer', left(coalesce(p_contact->>'answer', ''), 80), 'tag', left(coalesce(p_contact->>'tag', ''), 40), 'at', now()));\r
  return jsonb_build_object('prize', pz->>'id', 'code', v_code);\r
end $$;\r
\r
-- ---------- Público: jugar ----------\r
-- Con contacto (datos antes de girar): premio + código. Sin contacto: tiquete + premio, se cobra con claim_prize.\r
create or replace function public.play_game(p_slug text, p_game text, p_contact jsonb default null) returns jsonb\r
language plpgsql volatile security definer set search_path = public as $$\r
declare s public.shops; g jsonb; pz jsonb; prev jsonb; ph text; em text; pid text; n int; v_ip text; open_gp public.game_plays;\r
begin\r
  select * into s from public.shops where slug = lower(p_slug);\r
  if s.id is null then raise exception 'Tienda no encontrada'; end if;\r
  g := public.nx_active_game(s.id, p_game);\r
  if g is null then raise exception 'Este juego ya terminó'; end if;\r
  -- Sin datos no hay jugada en ningún juego: un tiquete anónimo se podría pedir una y otra vez (cambiando de\r
  -- conexión o falseando x-forwarded-for) hasta sacar el premio mayor. La tienda pide los datos antes de jugar.\r
  if p_contact is null or jsonb_typeof(p_contact) <> 'object' then raise exception 'Escribe tus datos para jugar.'; end if;\r
  if p_contact is not null then\r
    ph := coalesce(nullif(public.nx_phone(p_contact->>'phone'), ''), '');\r
    if length(ph) < 10 then ph := ''; end if;\r
    em := case when coalesce(p_contact->>'email', '') ~ '^\\S+@\\S+\\.\\S+$' then lower(btrim(p_contact->>'email')) else '' end;\r
    if ph = '' and em = '' then raise exception 'Escribe un WhatsApp (10 dígitos) o un correo válido.'; end if;\r
    if g->>'type' = 'ruleta' and g->>'ask' in ('antes', 'before') and (ph = '' or em = '') then raise exception 'Escribe tu celular (10 dígitos) y tu correo.'; end if;\r
    perform pg_advisory_xact_lock(hashtext(s.id::text || p_game || 'p' || ph)); perform pg_advisory_xact_lock(hashtext(s.id::text || p_game || 'e' || em));\r
    prev := public.nx_prev_play(s.id, p_game, ph, em);\r
    if prev is not null then return prev; end if;\r
  end if;\r
  select count(*) into n from public.game_plays where shop_id = s.id and created_at > now() - interval '1 hour';\r
  if n >= 2000 then raise exception 'Intenta más tarde'; end if;\r
  -- Sin datos: un tiquete abierto por conexión y juego (pedir otro devuelve el mismo; así no se puede pedir hasta sacar el premio mayor).\r
  if p_contact is null then\r
    v_ip := left(btrim(split_part(coalesce(nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for', ''), ',', 1)), 64);\r
    if v_ip <> '' then\r
      select * into open_gp from public.game_plays where shop_id = s.id and game = p_game and ip = v_ip and claimed_at is null and created_at > now() - interval '1 day' order by created_at desc limit 1;\r
      if open_gp.id is not null then return jsonb_build_object('ticket', open_gp.id, 'prize', open_gp.prize); end if;\r
    end if;\r
  end if;\r
  pz := public.nx_pick_prize(g);\r
  if pz is null then raise exception 'Este juego no tiene premios'; end if;\r
  pid := 'gp_' || replace(gen_random_uuid()::text, '-', '');\r
  insert into public.game_plays (id, shop_id, game, prize, ip) values (pid, s.id, p_game, pz->>'id', coalesce(v_ip, ''));\r
  if p_contact is null then return jsonb_build_object('ticket', pid, 'prize', pz->>'id'); end if;\r
  return public.nx_settle_play(s.id, g, pid, ph, em, p_contact);\r
end $$;\r
\r
-- ---------- Público: cobrar el premio de un tiquete ----------\r
drop function if exists public.claim_prize(text, text, text, jsonb);\r
create or replace function public.claim_prize(p_slug text, p_game text, p_ticket text, p_contact jsonb) returns jsonb\r
language plpgsql volatile security definer set search_path = public as $$\r
declare s public.shops; g jsonb; prev jsonb; ph text; em text; pid text; gp public.game_plays;\r
begin\r
  select * into s from public.shops where slug = lower(p_slug);\r
  if s.id is null then raise exception 'Tienda no encontrada'; end if;\r
  g := public.nx_active_game(s.id, p_game);\r
  if g is null then raise exception 'Este juego ya terminó'; end if;\r
  ph := coalesce(nullif(public.nx_phone(p_contact->>'phone'), ''), '');\r
  if length(ph) < 10 then ph := ''; end if;\r
  em := case when coalesce(p_contact->>'email', '') ~ '^\\S+@\\S+\\.\\S+$' then lower(btrim(p_contact->>'email')) else '' end;\r
  if ph = '' and em = '' then raise exception 'Escribe un WhatsApp (10 dígitos) o un correo válido.'; end if;\r
  -- Primero el tiquete: sin uno vigente no se consulta nada.\r
  select * into gp from public.game_plays where id = p_ticket and shop_id = s.id and game = p_game and created_at > now() - interval '1 day' for update;\r
  if gp.id is null then raise exception 'Este premio ya no es válido. Vuelve a jugar.'; end if;\r
  -- Ya jugó: recibe lo mismo de la primera vez.\r
  perform pg_advisory_xact_lock(hashtext(s.id::text || p_game || 'p' || ph)); perform pg_advisory_xact_lock(hashtext(s.id::text || p_game || 'e' || em));\r
  prev := public.nx_prev_play(s.id, p_game, ph, em);\r
  if prev is not null then return prev; end if;\r
  if gp.claimed_at is not null then raise exception 'Este premio ya no es válido. Vuelve a jugar.'; end if;\r
  pid := gp.id;\r
  return public.nx_settle_play(s.id, g, pid, ph, em, p_contact);\r
end $$;\r
\r
revoke execute on function public.nx_pick_prize(jsonb), public.nx_active_game(uuid, text), public.nx_prev_play(uuid, text, text, text),\r
  public.nx_settle_play(uuid, jsonb, text, text, text, jsonb), public.play_game(text, text, jsonb), public.claim_prize(text, text, text, jsonb) from public, anon, authenticated;\r
grant execute on function public.play_game(text, text, jsonb), public.claim_prize(text, text, text, jsonb) to anon, authenticated;\r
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
-- ---------- Público: cotizador 3D ----------\r
-- Función nueva, solo de lectura. Misma cuenta que quoteEstimate (src/commerce/print3d.js): si cambias una, cambia la otra.\r
-- Así los costos y el margen (shop_admin) no salen a la tienda pública: solo sale el precio aproximado.\r
create or replace function public.quote_3d(p_slug text, p_q jsonb) returns jsonb\r
language plpgsql stable security definer set search_path = public as $$\r
declare\r
  c jsonb; pr jsonb; q jsonb := coalesce(p_q, '{}');\r
  h float8; w float8; qty float8; fill float8; k float8; dens float8; mat text; speed text := q->>'speed';\r
  vol float8; grams float8; hours float8; cost float8; unit float8; total float8; margin float8; h1 float8;\r
begin\r
  select a.data->'settings'->'print3d' into c from public.shop_admin a join public.shops s on s.id = a.shop_id where s.slug = lower(p_slug);\r
  if not found then raise exception 'Tienda no encontrada'; end if;\r
  if c is null or jsonb_typeof(c) <> 'object' then c := '{}'; end if; -- sin ajustes de taller: los valores de fábrica\r
  c := '{"watts":150,"kwh":900,"wearHour":600,"failPct":10,"laborMin":5000,"margin":60,"minOrder":15000,"gramsPerHour":12}'::jsonb || jsonb_strip_nulls(c);\r
  pr := '{"PLA":85000,"PLA seda":110000,"PETG":95000,"TPU":140000}'::jsonb || coalesce(jsonb_strip_nulls(c->'prices'), '{}');\r
  h := least(60, greatest(1, coalesce(nullif(public.nx_num3d(q->'height'), 0), 10)));\r
  w := least(60, greatest(1, coalesce(nullif(public.nx_num3d(q->'width'), 0), h * 0.6)));\r
  fill := case q->>'shape' when 'compacta' then 0.5 when 'hueca' then 0 else 0.35 end;\r
  k := case q->>'infill' when 'ligero' then 0.10 when 'resistente' then 0.35 else 0.15 end;\r
  mat := case when q->>'material' in ('PLA', 'PLA seda', 'PETG', 'TPU') then q->>'material' else 'PLA' end;\r
  dens := case mat when 'PETG' then 1.27 when 'TPU' then 1.21 else 1.24 end;\r
  if fill = 0 then grams := (pi() * w * h + pi() * w * w / 4) * 0.1 * dens;\r
  else vol := h * w * w * fill; grams := 6 * power(vol, 2::float8 / 3) * 0.12 * dens + vol * k * dens; end if;\r
  grams := greatest(3, floor(grams + 0.5));\r
  hours := grams / greatest(0.1, public.nx_num3d(c->'gramsPerHour'));\r
  cost := floor(grams * (1 + public.nx_num3d(c->'failPct') / 100) * public.nx_num3d(pr->mat) / 1000\r
    + hours * public.nx_num3d(c->'watts') / 1000 * public.nx_num3d(c->'kwh') + hours * public.nx_num3d(c->'wearHour') + public.nx_num3d(c->'laborMin') + 0.5);\r
  h1 := floor(hours * 10 + 0.5) / 10;\r
  qty := least(500, greatest(1, floor(coalesce(nullif(public.nx_num3d(q->'qty'), 0), 1) + 0.5)));\r
  margin := least(90, greatest(0, public.nx_num3d(c->'margin')));\r
  unit := greatest(public.nx_num3d(c->'minOrder'), ceil(cost / (1 - margin / 100) / 1000) * 1000 - 100)\r
    * case when qty >= 50 then 0.75 when qty >= 20 then 0.82 when qty >= 10 then 0.88 when qty >= 5 then 0.94 else 1 end\r
    * case when speed = 'express' then 1.3 else 1 end;\r
  total := unit * qty;\r
  return jsonb_build_object('grams', grams, 'hours', h1, 'unit', floor(unit / 1000 + 0.5) * 1000,\r
    'low', floor(total * 0.85 / 1000 + 0.5) * 1000, 'high', floor(total * 1.2 / 1000 + 0.5) * 1000, 'qty', qty, 'material', mat,\r
    'days', greatest(case when speed = 'express' then 2 else 5 end, ceil(h1 * qty / case when speed = 'express' then 22 else 16 end) + 1));\r
end $$;\r
\r
-- Número de un json (número o texto con número); lo demás es 0.\r
create or replace function public.nx_num3d(v jsonb) returns float8\r
language sql immutable set search_path = public as $$\r
  select case when v #>> '{}' ~ '^\\s*-?[0-9]{1,12}(\\.[0-9]{1,12})?\\s*$' then (v #>> '{}')::float8 else 0 end\r
$$;\r
revoke execute on function public.nx_num3d(jsonb), public.quote_3d(text, jsonb) from public, anon, authenticated;\r
grant execute on function public.quote_3d(text, jsonb) to anon, authenticated;\r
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
-- ---------- Público: estado del pedido (enlace privado con token) ----------\r
-- Devuelve solo lo que el cliente puede ver: sin costos, notas internas, etiquetas ni riesgo.\r
create or replace function public.nx_public_order(o jsonb, cust jsonb) returns jsonb\r
language sql immutable set search_path = public as $$\r
  select jsonb_build_object(\r
    'number', o->'number', 'token', o->'token', 'createdAt', o->'createdAt', 'shippedAt', o->'shippedAt', 'deliveredAt', o->'deliveredAt',\r
    'cancelledAt', o->'cancelledAt', 'cancelReason', o->'cancelReason',\r
    'items', coalesce((select jsonb_agg(jsonb_build_object('title', i->'title', 'qty', i->'qty', 'price', i->'price', 'image', i->'image', 'tierOff', coalesce(i->'tierOff', '0'::jsonb),\r
              'productId', i->'productId', 'variantId', i->'variantId')) from jsonb_array_elements(coalesce(o->'items', '[]'::jsonb)) i), '[]'::jsonb),\r
    'subtotal', o->'subtotal', 'shipping', o->'shipping', 'discount', o->'discount', 'total', o->'total', 'refunded', coalesce(o->'refunded', '0'::jsonb), 'code', o->'code',\r
    'payment', o->'payment', 'fulfillment', o->'fulfillment', 'paymentMethod', o->'paymentMethod', 'codStatus', o->'codStatus',\r
    'carrier', o->'carrier', 'tracking', o->'tracking', 'city', o->'city', 'department', o->'department', 'address', o->'address',\r
    'name', coalesce(cust->>'name', o->'customer'->>'name', ''))\r
$$;\r
\r
create or replace function public.order_status(p_slug text, p_number int, p_token text) returns jsonb\r
language plpgsql stable security definer set search_path = public as $$\r
declare s public.shops; o jsonb; cust jsonb;\r
begin\r
  if length(coalesce(p_token, '')) < 16 then return null; end if;\r
  select * into s from public.shops where slug = lower(p_slug);\r
  if s.id is null then return null; end if;\r
  select r.data into o from public.records r where r.shop_id = s.id and r.kind = 'orders' and (r.data->>'number')::int = p_number and r.data->>'token' = p_token limit 1;\r
  if o is null then return null; end if;\r
  select c into cust from public.shop_admin a, jsonb_array_elements(a.data->'customers') c where a.shop_id = s.id and c->>'id' = o->>'customerId' limit 1;\r
  return public.nx_public_order(public.nx_wompi_overlay(s.id, o), cust) || coalesce(public.nx_wompi_last(s.id, o->>'id'), '{}'::jsonb);\r
end $$;\r
\r
-- "Buscar mi pedido": número + correo o celular con el que compró. Devuelve el enlace (número + token).\r
create or replace function public.order_lookup(p_slug text, p_number int, p_contact text) returns jsonb\r
language plpgsql stable security definer set search_path = public as $$\r
declare s public.shops; o jsonb; cust jsonb; v text := lower(btrim(coalesce(p_contact, ''))); d text;\r
begin\r
  select * into s from public.shops where slug = lower(p_slug);\r
  if s.id is null or v = '' then return null; end if;\r
  d := right(regexp_replace(v, '\\D', '', 'g'), 10);\r
  select r.data into o from public.records r where r.shop_id = s.id and r.kind = 'orders' and (r.data->>'number')::int = p_number limit 1;\r
  if o is null or o->>'token' is null then return null; end if;\r
  select c into cust from public.shop_admin a, jsonb_array_elements(a.data->'customers') c where a.shop_id = s.id and c->>'id' = o->>'customerId' limit 1;\r
  if (position('@' in v) > 0 and v in (lower(coalesce(o->'customer'->>'email', '')), lower(coalesce(cust->>'email', ''))))\r
     or (length(d) >= 7 and d in (right(regexp_replace(coalesce(o->'customer'->>'phone', ''), '\\D', '', 'g'), 10), right(regexp_replace(coalesce(cust->>'phone', ''), '\\D', '', 'g'), 10))) then\r
    return jsonb_build_object('number', o->'number', 'token', o->'token');\r
  end if;\r
  return null;\r
end $$;\r
\r
-- Quién puede llamar qué.\r
revoke execute on function public.nx_queue_hours(uuid) from public, anon, authenticated;\r
revoke execute on function public.get_storefront(text), public.quote_cart(text, jsonb, jsonb), public.place_order(text, jsonb, jsonb, jsonb),\r
  public.claim_prize(text, text, text, jsonb), public.submit_inbox(text, text, jsonb), public.order_status(text, int, text), public.order_lookup(text, int, text), public.nx_public_order(jsonb, jsonb), public.create_shop(text, text, jsonb, jsonb, jsonb), public.nx_is_owner(uuid), public.adjust_stock(uuid, jsonb),\r
  public.nx_find_code(uuid, jsonb, text), public.nx_code_error(jsonb, jsonb, numeric, jsonb), public.nx_price(uuid, jsonb, jsonb, jsonb), public.nx_lines(jsonb, jsonb), public.nx_line_in(jsonb, jsonb), public.nx_rule(jsonb, jsonb, jsonb, boolean) from public, anon;\r
grant execute on function public.get_storefront(text), public.quote_cart(text, jsonb, jsonb), public.place_order(text, jsonb, jsonb, jsonb),\r
  public.claim_prize(text, text, text, jsonb), public.play_game(text, text, jsonb), public.submit_inbox(text, text, jsonb), public.order_status(text, int, text), public.order_lookup(text, int, text) to anon, authenticated;\r
grant execute on function public.create_shop(text, text, jsonb, jsonb, jsonb), public.nx_is_owner(uuid), public.adjust_stock(uuid, jsonb) to authenticated;\r
revoke execute on function public.nx_class(jsonb), public.nx_combines(jsonb, jsonb) from public, anon;\r
revoke execute on function public.nx_combos(jsonb), public.nx_okwith(jsonb, jsonb), public.nx_combines_all(jsonb, jsonb), public.nx_need(jsonb), public.nx_prod_offs(jsonb, jsonb), public.nx_value(jsonb, jsonb, numeric) from public, anon;\r
\r
-- "Mi cuenta" del comprador: con sesión (Supabase Auth) y correo confirmado, sus pedidos en esta tienda.\r
-- Solo los pedidos cuyo correo es el de la cuenta; devuelve lo mismo que el enlace privado (sin costos ni notas).\r
create or replace function public.my_orders(p_slug text) returns jsonb\r
language plpgsql stable security definer set search_path = public as $$\r
declare s public.shops; em text; nm text; last jsonb;\r
begin\r
  select lower(btrim(u.email)), coalesce(u.raw_user_meta_data->>'name', '') into em, nm\r
    from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null;\r
  if coalesce(em, '') = '' then return null; end if;\r
  select * into s from public.shops where slug = lower(p_slug);\r
  if s.id is null then return null; end if;\r
  -- El perfil sale del último pedido hecho con ese mismo correo (no del CRM, que puede unir contactos por celular).\r
  select r.data into last from public.records r\r
    where r.shop_id = s.id and r.kind = 'orders' and lower(btrim(coalesce(r.data->'customer'->>'email', ''))) = em\r
    order by (r.data->>'number')::int desc limit 1;\r
  return jsonb_build_object(\r
    'email', em,\r
    'name', coalesce(nullif(last->'customer'->>'name', ''), nm),\r
    'profile', case when last is null then null else jsonb_build_object('name', last->'customer'->'name', 'phone', last->'customer'->'phone', 'department', last->'department', 'city', last->'city', 'address', last->'address') end,\r
    'orders', coalesce((select jsonb_agg(public.nx_public_order(public.nx_wompi_overlay(s.id, q.data), null) order by q.n desc) from (\r
        select r.data, (r.data->>'number')::int n from public.records r\r
        where r.shop_id = s.id and r.kind = 'orders' and r.data->>'token' is not null\r
          and lower(btrim(coalesce(r.data->'customer'->>'email', ''))) = em\r
        order by (r.data->>'number')::int desc limit 100) q), '[]'::jsonb));\r
end $$;\r
revoke execute on function public.my_orders(text) from public, anon;\r
grant execute on function public.my_orders(text) to authenticated;\r
grant execute on function public.nx_class(jsonb), public.nx_combines(jsonb, jsonb) to authenticated;\r
grant execute on function public.nx_live(jsonb, timestamptz), public.nx_money(numeric), public.nx_phone(text), public.nx_same_person(jsonb, jsonb),\r
  public.nx_find_code(uuid, jsonb, text), public.nx_code_error(jsonb, jsonb, numeric, jsonb), public.nx_price(uuid, jsonb, jsonb, jsonb), public.nx_lines(jsonb, jsonb), public.nx_line_in(jsonb, jsonb), public.nx_rule(jsonb, jsonb, jsonb, boolean) to authenticated;\r
\r
-- ---------- PQR: peticiones, quejas y reclamos (Ley 1480 art. 50, mod. Ley 2439 de 2024) ----------\r
-- El cliente radica desde la tienda y recibe un número de radicado con fecha y hora (constancia).\r
-- Va a la bandeja del panel (tipo 'pqr'); el dueño tiene 15 días hábiles para responder.\r
create or replace function public.submit_pqr(p_slug text, p_data jsonb) returns jsonb\r
language plpgsql volatile security definer set search_path = public as $$\r
declare s public.shops; n int; rad text; v_kind text := coalesce(p_data->>'kind', ''); v_key text; letters text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';\r
begin\r
  select * into s from public.shops where slug = lower(p_slug);\r
  if s.id is null then raise exception 'Tienda no encontrada'; end if;\r
  if coalesce(p_data->>'website', '') <> '' then return jsonb_build_object('radicado', 'PQR-0', 'at', now()); end if; -- trampa para robots\r
  if v_kind not in ('peticion', 'queja', 'reclamo', 'garantia', 'retracto', 'reversion', 'datos', 'felicitacion') then raise exception 'Elige el tipo de solicitud'; end if;\r
  if length(btrim(coalesce(p_data->>'name', ''))) not between 2 and 80 then raise exception 'Escribe tu nombre'; end if;\r
  if coalesce(p_data->>'email', '') !~ '^\\S+@\\S+\\.\\S+$' and length(public.nx_phone(p_data->>'phone')) < 10 then raise exception 'Escribe un correo o un celular válido para responderte'; end if;\r
  if length(btrim(coalesce(p_data->>'message', ''))) < 10 then raise exception 'Cuéntanos con más detalle qué pasó (mínimo 10 caracteres)'; end if;\r
  if length(p_data::text) > 6000 then raise exception 'El mensaje es demasiado largo'; end if;\r
  if not coalesce((p_data->>'consent')::boolean, false) then raise exception 'Debes autorizar el tratamiento de tus datos para poder responderte'; end if;\r
  v_key := coalesce(nullif(lower(btrim(p_data->>'email')), ''), public.nx_phone(p_data->>'phone'));\r
  select count(*) into n from public.records where shop_id = s.id and kind = 'inbox' and data->>'type' = 'pqr' and created_at > now() - interval '10 minutes'\r
    and coalesce(nullif(lower(data->>'email'), ''), public.nx_phone(data->>'phone')) = v_key;\r
  if n >= 3 then raise exception 'Ya recibimos tus solicitudes. Espera unos minutos.'; end if;\r
  select count(*) into n from public.records where shop_id = s.id and kind = 'inbox' and data->>'type' = 'pqr' and created_at > now() - interval '1 hour';\r
  if n >= 60 then raise exception 'Intenta de nuevo en unos minutos'; end if;\r
  rad := 'PQR-' || to_char(now() at time zone 'America/Bogota', 'YYMMDD') || '-' || (select string_agg(substr(letters, 1 + floor(random() * length(letters))::int, 1), '') from generate_series(1, 4));\r
  insert into public.records (shop_id, kind, id, data) values (s.id, 'inbox', 'in_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),\r
    jsonb_build_object('type', 'pqr', 'radicado', rad, 'kind', v_kind, 'name', left(btrim(p_data->>'name'), 80), 'email', left(lower(btrim(coalesce(p_data->>'email', ''))), 120),\r
      'phone', left(coalesce(p_data->>'phone', ''), 20), 'orderNumber', left(coalesce(p_data->>'orderNumber', ''), 12), 'message', left(btrim(p_data->>'message'), 2000),\r
      'wants', left(coalesce(p_data->>'wants', ''), 40), 'consent', true, 'at', now()));\r
  return jsonb_build_object('radicado', rad, 'at', now());\r
end $$;\r
\r
-- ---------- Claves privadas de la tienda (solo escritura) ----------\r
-- La clave de Brevo (correos) no va en el documento del panel: se guarda aquí y nadie la puede leer\r
-- desde el navegador, ni siquiera el dueño (solo cambiarla o borrarla). La usan los disparadores.\r
create table if not exists public.shop_secrets (\r
  shop_id uuid not null references public.shops(id) on delete cascade,\r
  name text not null check (name in ('brevo_key', 'wompi_integrity', 'wompi_events')),\r
  value text not null,\r
  updated_at timestamptz not null default now(),\r
  primary key (shop_id, name)\r
);\r
alter table public.shop_secrets enable row level security;\r
revoke all on public.shop_secrets from anon, authenticated;\r
\r
create or replace function public.set_shop_secret(p_shop uuid, p_name text, p_value text) returns boolean\r
language plpgsql volatile security definer set search_path = public as $$\r
begin\r
  if not public.nx_is_owner(p_shop) then raise exception 'Sin permiso'; end if;\r
  if p_name not in ('brevo_key', 'wompi_integrity', 'wompi_events') then raise exception 'Clave no válida'; end if;\r
  if coalesce(btrim(p_value), '') = '' then delete from public.shop_secrets where shop_id = p_shop and name = p_name; return false; end if;\r
  if length(p_value) > 300 then raise exception 'Clave demasiado larga'; end if;\r
  if p_name = 'wompi_integrity' and btrim(p_value) !~ '^(test|prod)_integrity_[A-Za-z0-9_-]+$' then raise exception 'El secreto de integridad empieza por test_integrity_ o prod_integrity_'; end if;\r
  if p_name = 'wompi_events' and btrim(p_value) !~ '^(test|prod)_events_[A-Za-z0-9_-]+$' then raise exception 'El secreto de eventos empieza por test_events_ o prod_events_'; end if;\r
  insert into public.shop_secrets (shop_id, name, value) values (p_shop, p_name, btrim(p_value))\r
    on conflict (shop_id, name) do update set value = excluded.value, updated_at = now();\r
  return true;\r
end $$;\r
create or replace function public.shop_secret_status(p_shop uuid) returns jsonb\r
language plpgsql stable security definer set search_path = public as $$\r
begin\r
  if not public.nx_is_owner(p_shop) then raise exception 'Sin permiso'; end if;\r
  return (select coalesce(jsonb_object_agg(name, jsonb_build_object('set', true, 'updatedAt', updated_at, 'hint', '…' || right(value, 4))), '{}') from public.shop_secrets where shop_id = p_shop);\r
end $$;\r
\r
-- ---------- Correos al cliente (Brevo) ----------\r
create or replace function public.nx_esc(t text) returns text language sql immutable as $$\r
  select replace(replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;') $$;\r
\r
-- Arma el correo con la marca de la tienda y lo encola en pg_net. Nunca bloquea el pedido.\r
create or replace function public.nx_mail_req(p_shop uuid, p_to text, p_name text, p_subject text, p_body text) returns bigint\r
language plpgsql volatile security definer set search_path = public as $$\r
declare k text; m jsonb; st jsonb; html text; foot text; rid bigint;\r
begin\r
  if coalesce(p_to, '') !~ '^\\S+@\\S+\\.\\S+$' then return null; end if;\r
  select value into k from public.shop_secrets where shop_id = p_shop and name = 'brevo_key';\r
  select a.data->'settings' into st from public.shop_admin a where a.shop_id = p_shop;\r
  m := st->'mail';\r
  if k is null or m is null or not coalesce((m->>'enabled')::boolean, false) or coalesce(m->>'fromEmail', '') !~ '^\\S+@\\S+\\.\\S+$' then return null; end if;\r
  foot := public.nx_esc(coalesce(st->'legal'->>'name', st->>'storeName')) || case when coalesce(st->'legal'->>'doc', '') <> '' then ' · ' || public.nx_esc(coalesce(st->'legal'->>'docType', 'CC')) || ' ' || public.nx_esc(st->'legal'->>'doc') else '' end\r
    || ' · ' || public.nx_esc(coalesce(st->'legal'->>'city', 'Medellín')) || ', Colombia';\r
  html := '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#1c1c1e">'\r
    || '<h2 style="margin:0 0 4px">' || public.nx_esc(st->>'storeName') || '</h2><hr style="border:0;border-top:1px solid #eee">'\r
    || p_body\r
    || '<hr style="border:0;border-top:1px solid #eee;margin-top:24px"><p style="font-size:12px;color:#888">' || foot\r
    || '<br>¿Algo no salió bien? Responde este correo o radica una PQR en la tienda. Superintendencia de Industria y Comercio: <a href="https://www.sic.gov.co">www.sic.gov.co</a></p></div>';\r
  select net.http_post(url := 'https://api.brevo.com/v3/smtp/email',\r
    body := jsonb_build_object('sender', jsonb_build_object('email', m->>'fromEmail', 'name', coalesce(nullif(m->>'fromName', ''), st->>'storeName')),\r
      'to', jsonb_build_array(jsonb_build_object('email', lower(btrim(p_to)), 'name', left(coalesce(p_name, ''), 80))),\r
      'replyTo', jsonb_build_object('email', coalesce(nullif(m->>'replyTo', ''), m->>'fromEmail')),\r
      'subject', left(p_subject, 150), 'htmlContent', html),\r
    headers := jsonb_build_object('api-key', k, 'Content-Type', 'application/json', 'accept', 'application/json')) into rid;\r
  return rid;\r
exception when others then return null;\r
end $$;\r
create or replace function public.nx_mail(p_shop uuid, p_to text, p_name text, p_subject text, p_body text) returns boolean\r
language sql volatile security definer set search_path = public as $$ select public.nx_mail_req(p_shop, p_to, p_name, p_subject, p_body) is not null $$;\r
\r
create or replace function public.nx_items_html(items jsonb) returns text language sql immutable as $$\r
  select '<table style="width:100%;border-collapse:collapse;font-size:14px">' || coalesce(string_agg('<tr><td style="padding:6px 0">' || (i->>'qty') || ' × ' || public.nx_esc(i->>'title') || '</td><td style="text-align:right">'\r
    || public.nx_money((i->>'price')::numeric * (i->>'qty')::int) || '</td></tr>', ''), '') || '</table>'\r
  from jsonb_array_elements(coalesce(items, '[]')) i $$;\r
\r
create or replace function public.nx_mail_events() returns trigger\r
language plpgsql security definer set search_path = public as $$\r
declare d jsonb := new.data; o jsonb := case when tg_op = 'UPDATE' then old.data else null end; url text; st jsonb; email text; nm text;\r
begin\r
  select a.data->'settings' into st from public.shop_admin a where a.shop_id = new.shop_id;\r
  url := coalesce(nullif(st->>'storeUrl', ''), '');\r
  if new.kind = 'orders' then\r
    email := coalesce(nullif(d->'customer'->>'email', ''), d->>'email');\r
    nm := split_part(btrim(coalesce(d->'customer'->>'name', d->>'name', '')), ' ', 1);\r
    if tg_op = 'INSERT' and coalesce((d->>'pending')::boolean, false) then\r
      perform public.nx_mail(new.shop_id, email, nm, 'Recibimos tu pedido #' || (d->>'number'),\r
        '<p>Hola ' || public.nx_esc(nm) || ', recibimos tu pedido <b>#' || (d->>'number') || '</b>. Esta es tu constancia.</p>' || public.nx_items_html(d->'items')\r
        || '<p>Envío: ' || case when coalesce((d->>'shipping')::numeric, 0) = 0 then 'gratis' else public.nx_money((d->>'shipping')::numeric) end || '<br><b>Total: ' || public.nx_money((d->>'total')::numeric) || '</b><br>Pago: '\r
        || case d->>'paymentMethod' when 'contraentrega' then 'contra entrega (te escribimos para confirmar)' when 'wompi' then 'en línea con Wompi (tarjeta, PSE o Nequi). Si no alcanzaste a pagar, hazlo desde «Ver mi pedido».' when 'transferencia' then 'transferencia' || case when coalesce(st->'checkout'->>'bankInfo', '') <> '' then ' a ' || public.nx_esc(st->'checkout'->>'bankInfo') || '. Escribe el número de pedido en la referencia.' else '' end else 'acordado por WhatsApp' end || '</p>'\r
        || case when url <> '' and coalesce(d->>'token', '') <> '' then '<p><a href="' || url || '#/tienda/pedido/' || (d->>'number') || '/' || (d->>'token') || '" style="background:#111;color:#fff;padding:10px 16px;border-radius:999px;text-decoration:none">Ver mi pedido</a></p>' else '' end\r
        || '<p style="font-size:13px;color:#666">Tienes derecho de retracto: 5 días hábiles desde que recibes (no aplica a piezas hechas a tu medida). Te devolvemos el dinero en máximo 15 días calendario.</p>');\r
    elsif tg_op = 'UPDATE' and coalesce(d->>'fulfillment', '') = 'enviado' and coalesce(o->>'fulfillment', '') <> 'enviado' then\r
      perform public.nx_mail(new.shop_id, email, nm, 'Tu pedido #' || (d->>'number') || ' va en camino',\r
        '<p>Hola ' || public.nx_esc(nm) || ', tu pedido <b>#' || (d->>'number') || '</b> salió del taller.</p><p>Transportadora: <b>' || public.nx_esc(coalesce(nullif(d->>'carrier', ''), 'por confirmar')) || '</b>'\r
        || case when coalesce(d->>'tracking', '') <> '' then '<br>Guía: <b>' || public.nx_esc(d->>'tracking') || '</b>' else '' end || '</p>');\r
    end if;\r
  elsif new.kind = 'inbox' and tg_op = 'INSERT' and d->>'type' = 'pqr' then\r
    perform public.nx_mail(new.shop_id, d->>'email', '', 'Radicamos tu solicitud ' || (d->>'radicado'),\r
      -- Texto fijo: nunca repite lo que escribió quien radicó (así no sirve para mandar spam a terceros).\r
      '<p>Hola, recibimos tu solicitud.</p><p>Radicado: <b>' || (d->>'radicado') || '</b><br>Fecha y hora: '\r
      || to_char((d->>'at')::timestamptz at time zone 'America/Bogota', 'DD/MM/YYYY HH24:MI') || ' (hora de Colombia)<br>Tipo: ' || public.nx_esc(d->>'kind') || '</p><p>Te respondemos por escrito en máximo 15 días hábiles. Si no hiciste esta solicitud, ignora este correo.</p>');\r
  end if;\r
  return new;\r
exception when others then return new;\r
end $$;\r
drop trigger if exists nx_mail_events on public.records;\r
do $$ begin\r
  if exists (select 1 from pg_extension where extname = 'pg_net') then\r
    create trigger nx_mail_events after insert or update on public.records for each row execute function public.nx_mail_events();\r
  end if;\r
end $$;\r
\r
-- Correo de prueba (solo el dueño). Devuelve el id de la solicitud para leer la respuesta de Brevo.\r
drop function if exists public.send_test_email(uuid, text);\r
drop function if exists public.mail_status(uuid, bigint);\r
-- Cada prueba queda ligada a su tienda: nadie puede leer la respuesta de otra.\r
create table if not exists public.shop_mail_tests (shop_id uuid not null references public.shops(id) on delete cascade, req_id bigint not null, at timestamptz not null default now(), primary key (shop_id, req_id));\r
alter table public.shop_mail_tests enable row level security;\r
revoke all on public.shop_mail_tests from anon, authenticated;\r
create or replace function public.send_test_email(p_shop uuid, p_to text) returns bigint\r
language plpgsql volatile security definer set search_path = public as $$\r
declare rid bigint; n int;\r
begin\r
  if not public.nx_is_owner(p_shop) then raise exception 'Sin permiso'; end if;\r
  select count(*) into n from public.shop_mail_tests where shop_id = p_shop and at > now() - interval '1 hour';\r
  if n >= 10 then raise exception 'Demasiadas pruebas: espera un rato'; end if;\r
  rid := public.nx_mail_req(p_shop, p_to, '', 'Prueba de correo de tu tienda', '<p>¡Funciona! Así les llegarán los correos a tus clientes. ✅</p>');\r
  if rid is not null then insert into public.shop_mail_tests (shop_id, req_id) values (p_shop, rid); end if;\r
  return rid;\r
end $$;\r
-- Respuesta de Brevo a ESA prueba (solo esa solicitud, nunca la de otra tienda).\r
create or replace function public.mail_status(p_shop uuid, p_req bigint) returns jsonb\r
language plpgsql stable security definer set search_path = public, net as $$\r
declare r jsonb;\r
begin\r
  if not public.nx_is_owner(p_shop) then raise exception 'Sin permiso'; end if;\r
  if not exists (select 1 from public.shop_mail_tests where shop_id = p_shop and req_id = p_req) then return null; end if;\r
  select jsonb_build_object('status', status_code, 'body', left(coalesce(content::text, error_msg, ''), 300)) into r from net._http_response where id = p_req;\r
  return r;\r
exception when others then return null;\r
end $$;\r
\r
-- ---------- Avisos al celular del dueño (ntfy) ----------\r
-- Cuando entra un pedido de la tienda o una cotización, el servidor manda una notificación al tema\r
-- de ntfy que el dueño eligió en Configuración → Notificaciones. Solo datos mínimos: número, total,\r
-- forma de pago y productos (nunca nada que escriba el cliente). Si algo falla, el pedido sigue.\r
do $$ begin\r
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then create extension if not exists pg_net with schema extensions; end if;\r
end $$;\r
\r
create or replace function public.nx_notify() returns trigger\r
language plpgsql security definer set search_path = public as $$\r
declare n jsonb; d jsonb := new.data; title text; msg text; tags jsonb;\r
begin\r
  -- ntfy es un servicio de afuera: nada que escriba el cliente (nombre, ciudad, mensajes) sale en el aviso.\r
  select a.data->'settings'->'notify' into n from public.shop_admin a where a.shop_id = new.shop_id;\r
  if n is null or not coalesce((n->>'enabled')::boolean, false) or coalesce(n->>'ntfyTopic', '') !~ '^[A-Za-z0-9_-]{16,64}$' then return new; end if;\r
  if new.kind = 'orders' and coalesce((d->>'pending')::boolean, false) then\r
    title := 'Pedido #' || coalesce(d->>'number', '?') || ' · ' || public.nx_money(coalesce((d->>'total')::numeric, 0));\r
    msg := concat_ws(' · ', case d->>'paymentMethod' when 'contraentrega' then 'contra entrega (confírmalo)' when 'transferencia' then 'transferencia' when 'whatsapp' then 'por WhatsApp' when 'wompi' then 'pago en línea (esperando a Wompi)' end)\r
           || E'\\n' || coalesce((select string_agg((i->>'qty') || ' × ' || (i->>'title'), E'\\n') from (select value i from jsonb_array_elements(coalesce(d->'items', '[]')) limit 5) x), '');\r
    tags := '["package"]';\r
  elsif new.kind = 'inbox' and d->>'type' = 'contacto' and d ? 'quote' then\r
    title := 'Cotización 3D nueva';\r
    msg := 'Estimado: ' || public.nx_money(coalesce((d->'quote'->>'low')::numeric, 0)) || ' – ' || public.nx_money(coalesce((d->'quote'->>'high')::numeric, 0));\r
    tags := '["printer"]';\r
  elsif new.kind = 'inbox' and d->>'type' = 'contacto' and d ? 'formId' then\r
    title := 'Formulario nuevo'; msg := 'Alguien llenó un formulario en la tienda.'; tags := '["memo"]';\r
  elsif new.kind = 'inbox' and d->>'type' = 'contacto' and d->>'source' = 'Página de contacto' then\r
    title := '✉️ Mensaje de un cliente';\r
    msg := 'Léelo y respóndelo desde el panel.'; tags := '["envelope"]';\r
  elsif new.kind = 'inbox' and d->>'type' = 'pqr' then\r
    title := '⚠️ ' || upper(coalesce(d->>'kind', 'PQR')) || ' ' || coalesce(d->>'radicado', '') ; msg := E'Léela en el panel.\\nTienes 15 días hábiles para responder.'; tags := '["warning"]';\r
  elsif new.kind = 'inbox' and d->>'type' = 'pago' then\r
    title := case when d->>'status' = 'APPROVED' then '💳 Pago aprobado · pedido #' else '⚠️ Pago anulado · pedido #' end || coalesce(d->>'number', '?');\r
    msg := public.nx_money(coalesce((d->>'amount')::numeric, 0)) || ' con Wompi' || case when coalesce(d->>'method', '') <> '' then ' (' || (d->>'method') || ')' else '' end || case when d->>'env' = 'test' then ' · PRUEBA' else '' end;\r
    tags := '["moneybag"]';\r
  elsif new.kind = 'inbox' and d->>'type' = 'resena' then\r
    title := 'Reseña nueva por aprobar'; msg := repeat('★', coalesce((d->>'stars')::int, 0)); tags := '["star"]';\r
  else return new; end if;\r
  perform net.http_post(url := 'https://ntfy.sh/',\r
    body := jsonb_build_object('topic', n->>'ntfyTopic', 'title', title, 'message', msg, 'tags', tags, 'click', coalesce(n->>'clickUrl', '')),\r
    headers := '{"Content-Type": "application/json"}'::jsonb);\r
  return new;\r
exception when others then return new;\r
end $$;\r
revoke execute on function public.nx_notify() from public, anon, authenticated;\r
drop trigger if exists nx_notify on public.records;\r
do $$ begin\r
  if exists (select 1 from pg_extension where extname = 'pg_net') then\r
    create trigger nx_notify after insert on public.records for each row execute function public.nx_notify();\r
  end if;\r
end $$;\r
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
\r
\r
-- ---------- Pagos en línea con Wompi (tarjeta, PSE, Nequi, Bancolombia) ----------\r
-- El navegador nunca ve los secretos: la firma de integridad se calcula aquí, y SOLO el evento\r
-- firmado por Wompi (webhook → Edge Function «wompi» → wompi_event) marca un pago como aprobado.\r
-- La vuelta del cliente desde Wompi (?id=…) es solo informativa: ese id lo controla quien compra,\r
-- y con su propia cuenta de Wompi podría inventar un pago «aprobado» con la referencia de su pedido.\r
alter table public.shop_secrets drop constraint if exists shop_secrets_name_check;\r
alter table public.shop_secrets add constraint shop_secrets_name_check check (name in ('brevo_key', 'wompi_integrity', 'wompi_events'));\r
\r
create table if not exists public.payments (\r
  shop_id uuid not null references public.shops(id) on delete cascade,\r
  tx_id text not null,\r
  order_id text not null,\r
  reference text not null,\r
  status text not null,\r
  amount_in_cents bigint not null default 0,\r
  method text not null default '',\r
  env text not null default '',\r
  data jsonb not null default '{}',\r
  created_at timestamptz not null default now(),\r
  updated_at timestamptz not null default now(),\r
  primary key (shop_id, tx_id)\r
);\r
create index if not exists payments_order_idx on public.payments (shop_id, order_id);\r
alter table public.payments enable row level security;\r
revoke all on public.payments from anon, authenticated;\r
\r
-- Ambiente según la llave pública: pub_test_ → pruebas (sandbox), pub_prod_ → producción.\r
create or replace function public.nx_wompi_mode(k text) returns text language sql immutable as $$\r
  select case when k ~ '^pub_test_' then 'test' when k ~ '^pub_prod_' then 'prod' end $$;\r
\r
-- Lista para cobrar: activa, con llave pública y secreto de integridad del MISMO ambiente.\r
create or replace function public.nx_wompi_ready(p_shop uuid) returns boolean\r
language sql stable security definer set search_path = public as $$\r
  select coalesce((\r
    select coalesce((w->>'enabled')::boolean, false) and public.nx_wompi_mode(w->>'publicKey') is not null\r
      and exists (select 1 from public.shop_secrets x where x.shop_id = p_shop and x.name = 'wompi_integrity' and x.value ~ ('^' || public.nx_wompi_mode(w->>'publicKey') || '_integrity_'))\r
    from (select a.data->'settings'->'payments'->'wompi' w from public.shop_admin a where a.shop_id = p_shop) t), false) $$;\r
\r
-- Lo aprobado de un pedido (centavos) y cómo se ve para el cliente.\r
create or replace function public.nx_wompi_paid(p_shop uuid, p_order text) returns bigint\r
language sql stable security definer set search_path = public as $$\r
  select coalesce(sum(amount_in_cents), 0)::bigint from public.payments where shop_id = p_shop and order_id = p_order and status = 'APPROVED' $$;\r
create or replace function public.nx_wompi_overlay(p_shop uuid, o jsonb) returns jsonb\r
language sql stable security definer set search_path = public as $$\r
  select case when o->>'paymentMethod' = 'wompi' and coalesce(o->>'payment', '') = 'pendiente'\r
      and public.nx_wompi_paid(p_shop, o->>'id') >= round(coalesce((o->>'total')::numeric, 0) * 100)\r
    then o || '{"payment": "pagado"}'::jsonb else o end $$;\r
create or replace function public.nx_wompi_last(p_shop uuid, p_order text) returns jsonb\r
language sql stable security definer set search_path = public as $$\r
  select jsonb_build_object('wompi', jsonb_build_object('id', p.tx_id, 'status', p.status, 'method', p.method, 'at', p.updated_at, 'test', p.env = 'test'))\r
  from public.payments p where p.shop_id = p_shop and p.order_id = p_order order by p.updated_at desc limit 1 $$;\r
\r
-- Público: datos firmados para ir a pagar un pedido a Wompi (al crearlo o con «Pagar ahora»).\r
-- Cada intento tiene su propia referencia (<id del pedido>-<milisegundos>); el monto sale del pedido.\r
create or replace function public.wompi_checkout(p_slug text, p_number int, p_token text) returns jsonb\r
language plpgsql volatile security definer set search_path = public as $$\r
declare s public.shops; o jsonb; w jsonb; k text; ref text; cents bigint;\r
begin\r
  if length(coalesce(p_token, '')) < 16 then raise exception 'Pedido no encontrado'; end if;\r
  select * into s from public.shops where slug = lower(p_slug);\r
  if s.id is null then raise exception 'Tienda no encontrada'; end if;\r
  select r.data into o from public.records r where r.shop_id = s.id and r.kind = 'orders' and (r.data->>'number')::int = p_number and r.data->>'token' = p_token limit 1;\r
  if o is null then raise exception 'Pedido no encontrado'; end if;\r
  if coalesce(o->>'paymentMethod', '') <> 'wompi' then raise exception 'Este pedido no se paga en línea'; end if;\r
  if o->>'fulfillment' = 'cancelado' then raise exception 'Este pedido fue cancelado'; end if;\r
  if public.nx_wompi_overlay(s.id, o)->>'payment' <> 'pendiente' then raise exception 'Este pedido ya está pagado'; end if;\r
  if not public.nx_wompi_ready(s.id) then raise exception 'El pago en línea no está disponible en este momento. Escríbenos para pagar de otra forma.'; end if;\r
  select a.data->'settings'->'payments'->'wompi' into w from public.shop_admin a where a.shop_id = s.id;\r
  select x.value into k from public.shop_secrets x where x.shop_id = s.id and x.name = 'wompi_integrity';\r
  cents := round(coalesce((o->>'total')::numeric, 0) * 100)::bigint;\r
  if cents <= 0 then raise exception 'Este pedido no tiene saldo por pagar'; end if;\r
  ref := (o->>'id') || '-' || floor(extract(epoch from clock_timestamp()) * 1000)::bigint;\r
  return jsonb_build_object('publicKey', w->>'publicKey', 'currency', 'COP', 'amountInCents', cents, 'reference', ref,\r
    -- Wompi: SHA-256 de <referencia><monto en centavos><moneda><secreto de integridad>.\r
    'signature', encode(sha256(convert_to(ref || cents::text || 'COP' || k, 'UTF8')), 'hex'),\r
    'email', case when coalesce(o->'customer'->>'email', '') ~ '^\\S+@\\S+\\.\\S+$' then o->'customer'->>'email' end,\r
    'name', nullif(btrim(coalesce(o->'customer'->>'name', '')), ''));\r
end $$;\r
\r
-- Evento de Wompi (lo llama la Edge Function con la llave de servicio). Verifica el checksum con\r
-- el secreto de eventos de la tienda: SHA-256 de los valores de signature.properties (en orden),\r
-- luego timestamp y luego el secreto. Devuelve ok=true también cuando se ignora (Wompi no reintenta).\r
create or replace function public.wompi_event(p_slug text, p_body jsonb) returns jsonb\r
language plpgsql volatile security definer set search_path = public as $$\r
declare s public.shops; k text; tx jsonb; props jsonb; raw text := ''; p text; oid text; o jsonb; prev text; prev_ts bigint; ts bigint; st text; cents bigint; nm text;\r
begin\r
  select * into s from public.shops where slug = lower(coalesce(p_slug, ''));\r
  if s.id is null then return jsonb_build_object('ok', false, 'why', 'tienda'); end if;\r
  select x.value into k from public.shop_secrets x where x.shop_id = s.id and x.name = 'wompi_events';\r
  if k is null then return jsonb_build_object('ok', false, 'why', 'falta el secreto de eventos'); end if;\r
  props := p_body->'signature'->'properties';\r
  if props is null or jsonb_typeof(props) <> 'array' then return jsonb_build_object('ok', false, 'why', 'firma'); end if;\r
  for p in select value from jsonb_array_elements_text(props) with ordinality order by ordinality loop\r
    raw := raw || coalesce((p_body->'data') #>> string_to_array(p, '.'), '');\r
  end loop;\r
  raw := raw || coalesce(p_body->>'timestamp', '') || k;\r
  if encode(sha256(convert_to(raw, 'UTF8')), 'hex') <> lower(coalesce(p_body->'signature'->>'checksum', '')) then\r
    return jsonb_build_object('ok', false, 'why', 'firma');\r
  end if;\r
  -- Un evento de pruebas nunca toca una tienda en producción (ni al revés).\r
  if coalesce(p_body->>'environment', '') <> split_part(k, '_', 1) then return jsonb_build_object('ok', false, 'why', 'ambiente'); end if;\r
  if coalesce(p_body->>'event', '') <> 'transaction.updated' then return jsonb_build_object('ok', true, 'ignored', true); end if;\r
  tx := p_body->'data'->'transaction';\r
  oid := regexp_replace(coalesce(tx->>'reference', ''), '-[0-9]+$', '');\r
  select r.data into o from public.records r where r.shop_id = s.id and r.kind = 'orders' and r.id = oid;\r
  if o is null then return jsonb_build_object('ok', true, 'ignored', true, 'why', 'no es un pedido de esta tienda'); end if;\r
  if coalesce(tx->>'currency', '') <> 'COP' or coalesce(tx->>'id', '') = '' then return jsonb_build_object('ok', false, 'why', 'transacción'); end if;\r
  st := upper(coalesce(tx->>'status', ''));\r
  cents := coalesce((tx->>'amount_in_cents')::bigint, 0);\r
  ts := coalesce(nullif(p_body->>'timestamp', '')::bigint, 0);\r
  select y.status, coalesce((y.data->>'ts')::bigint, 0) into prev, prev_ts from public.payments y where y.shop_id = s.id and y.tx_id = tx->>'id' for update;\r
  -- Wompi reintenta hasta 24 h después: un aviso viejo (o repetido) no puede deshacer uno más nuevo,\r
  -- y anulado, rechazado y error son finales (un pago anulado no vuelve a quedar aprobado).\r
  if prev is not null and (ts <= prev_ts or prev in ('VOIDED', 'DECLINED', 'ERROR')) then\r
    return jsonb_build_object('ok', true, 'ignored', true, 'why', 'aviso viejo o pago ya cerrado', 'status', prev);\r
  end if;\r
  insert into public.payments (shop_id, tx_id, order_id, reference, status, amount_in_cents, method, env, data)\r
    values (s.id, tx->>'id', oid, tx->>'reference', st, cents, coalesce(tx->>'payment_method_type', ''), p_body->>'environment',\r
      jsonb_build_object('message', tx->>'status_message', 'sentAt', p_body->>'sent_at', 'ts', ts))\r
    on conflict (shop_id, tx_id) do update set status = excluded.status, amount_in_cents = excluded.amount_in_cents, method = excluded.method,\r
      data = excluded.data, updated_at = now();\r
  -- Al panel solo llega lo que cambia la plata: un pago aprobado o un aprobado que luego se anuló.\r
  if (st = 'APPROVED') <> (coalesce(prev, '') = 'APPROVED') and (st = 'APPROVED' or prev = 'APPROVED') then\r
    insert into public.records (shop_id, kind, id, data) values (s.id, 'inbox', 'pay_' || (tx->>'id') || '_' || lower(st), jsonb_build_object(\r
      'type', 'pago', 'status', st, 'orderId', oid, 'number', o->'number', 'txId', tx->>'id', 'amount', round(cents / 100.0, 2),\r
      'method', coalesce(tx->>'payment_method_type', ''), 'env', p_body->>'environment', 'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')))\r
      on conflict do nothing;\r
    if st = 'APPROVED' then\r
      nm := split_part(btrim(coalesce(o->'customer'->>'name', '')), ' ', 1);\r
      perform public.nx_mail(s.id, o->'customer'->>'email', nm, 'Recibimos tu pago del pedido #' || (o->>'number'),\r
        '<p>Hola ' || public.nx_esc(nm) || ', Wompi nos confirmó tu pago de <b>' || public.nx_money(cents / 100.0) || '</b> por el pedido <b>#' || (o->>'number')\r
        || '</b>. Ya lo estamos preparando y te avisamos cuando salga.</p>');\r
    end if;\r
  end if;\r
  return jsonb_build_object('ok', true, 'status', st);\r
end $$;\r
\r
revoke execute on function public.wompi_event(text, jsonb), public.nx_wompi_ready(uuid), public.nx_wompi_paid(uuid, text), public.nx_wompi_overlay(uuid, jsonb), public.nx_wompi_last(uuid, text) from public, anon, authenticated;\r
revoke execute on function public.wompi_checkout(text, int, text) from public;\r
grant execute on function public.wompi_checkout(text, int, text) to anon, authenticated;\r
do $$ begin\r
  if exists (select 1 from pg_roles where rolname = 'service_role') then\r
    grant execute on function public.wompi_event(text, jsonb) to service_role;\r
    grant select on public.payments to service_role;\r
  end if;\r
end $$;\r
\r
-- Permisos de PQR, correos y claves (después de crear las funciones).\r
revoke execute on function public.nx_mail(uuid, text, text, text, text), public.nx_mail_req(uuid, text, text, text, text), public.nx_mail_events(), public.nx_items_html(jsonb), public.nx_esc(text) from public, anon, authenticated;\r
revoke execute on function public.submit_pqr(text, jsonb), public.set_shop_secret(uuid, text, text), public.shop_secret_status(uuid), public.send_test_email(uuid, text), public.mail_status(uuid, bigint) from public, anon;\r
grant execute on function public.submit_pqr(text, jsonb) to anon, authenticated;\r
grant execute on function public.set_shop_secret(uuid, text, text), public.shop_secret_status(uuid), public.send_test_email(uuid, text), public.mail_status(uuid, bigint) to authenticated;\r
\r
\r
-- ---------- Respaldo diario ----------\r
-- El plan gratis de Supabase no guarda copias descargables. Cada madrugada (3:15 a. m. de Colombia)\r
-- se guarda una foto de cada tienda: panel, página pública, inventario, códigos, pedidos y bandeja, y pagos.\r
-- Las claves secretas (shop_secrets) NO se copian. Se guardan 14 días. Nadie desde la tienda ni desde el\r
-- panel puede leer esta tabla: solo el dueño del proyecto con el SQL de Supabase.\r
-- Para restaurar el panel de una tienda (ejemplo, en el editor SQL de Supabase):\r
--   update public.shop_admin a set data = b.admin, version = a.version + 1\r
--   from public.shop_backups b where b.id = <id> and a.shop_id = b.shop_id;\r
create table if not exists public.shop_backups (\r
  id bigint generated always as identity primary key,\r
  shop_id uuid not null references public.shops(id) on delete cascade,\r
  taken_at timestamptz not null default now(),\r
  shop jsonb, admin jsonb, admin_version int, public_doc jsonb,\r
  inventory jsonb, codes jsonb, records jsonb, payments jsonb,\r
  counts jsonb\r
);\r
create index if not exists shop_backups_shop_at on public.shop_backups (shop_id, taken_at desc);\r
alter table public.shop_backups enable row level security;\r
revoke all on public.shop_backups from public, anon, authenticated;\r
\r
create or replace function public.nx_backup(p_keep_days int default 14) returns int\r
language plpgsql security definer set search_path = public as $$\r
declare s public.shops; n int := 0;\r
begin\r
  for s in select * from public.shops loop\r
    insert into public.shop_backups (shop_id, shop, admin, admin_version, public_doc, inventory, codes, records, payments, counts)\r
    select s.id, to_jsonb(s),\r
      (select a.data from public.shop_admin a where a.shop_id = s.id),\r
      (select a.version from public.shop_admin a where a.shop_id = s.id),\r
      (select to_jsonb(p) - 'shop_id' from public.shop_public p where p.shop_id = s.id),\r
      coalesce((select jsonb_agg(to_jsonb(i) - 'shop_id') from public.inventory i where i.shop_id = s.id), '[]'),\r
      coalesce((select jsonb_agg(to_jsonb(c) - 'shop_id') from public.codes c where c.shop_id = s.id), '[]'),\r
      coalesce((select jsonb_agg(to_jsonb(r) - 'shop_id') from public.records r where r.shop_id = s.id), '[]'),\r
      coalesce((select jsonb_agg(to_jsonb(y) - 'shop_id') from public.payments y where y.shop_id = s.id), '[]'),\r
      jsonb_build_object(\r
        'orders', (select count(*) from public.records r where r.shop_id = s.id and r.kind = 'orders'),\r
        'inbox', (select count(*) from public.records r where r.shop_id = s.id and r.kind = 'inbox'),\r
        'payments', (select count(*) from public.payments y where y.shop_id = s.id));\r
    n := n + 1;\r
  end loop;\r
  delete from public.shop_backups where taken_at < now() - make_interval(days => greatest(p_keep_days, 1));\r
  return n;\r
end $$;\r
revoke execute on function public.nx_backup(int) from public, anon, authenticated;\r
\r
-- Programarlo con pg_cron si el proyecto lo tiene (Supabase sí; las pruebas locales no).\r
do $$ begin\r
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then\r
    create extension if not exists pg_cron;\r
    perform cron.unschedule(jobid) from cron.job where jobname = 'nx-backup-diario';\r
    perform cron.schedule('nx-backup-diario', '15 8 * * *', 'select public.nx_backup(14)');\r
  end if;\r
end $$;\r
\r
-- =====================================================================================\r
-- Nexo · atención al cliente de Nexlora Shop (chat web, WhatsApp oficial, SMS y correo)\r
-- Se puede correr varias veces. Deshacer: 2026-12-22-nexo-deshacer.sql\r
--\r
-- · chat_threads: una conversación por cliente y canal (web, whatsapp, sms, email).\r
-- · chat_messages: cada mensaje. dir = in (cliente), out (tienda), bot (respuesta automática).\r
-- · El público solo usa funciones: chat_start / chat_post / chat_poll, con un token secreto\r
--   por visitante (en la base se guarda solo su SHA-256).\r
-- · Lo que llega de WhatsApp o SMS lo escribe la Edge Function «nexo» con la llave de servicio\r
--   (nexo_inbound / nexo_status), después de verificar la firma de Meta o de Twilio.\r
-- · El dueño lee y responde con RLS; el panel se entera al instante por Realtime.\r
-- =====================================================================================\r
\r
create table if not exists public.chat_threads (\r
  id uuid primary key default gen_random_uuid(),\r
  shop_id uuid not null references public.shops(id) on delete cascade,\r
  channel text not null check (channel in ('web', 'whatsapp', 'sms', 'email')),\r
  address text not null default '',            -- celular (solo dígitos) o correo; '' en el chat web\r
  secret_hash text,                            -- chat web: sha256 del token del visitante\r
  name text not null default '' check (length(name) <= 80),\r
  contact jsonb not null default '{}',\r
  last_in_at timestamptz,                      -- último mensaje del cliente (ventana de 24 h de WhatsApp)\r
  last_at timestamptz not null default now(),\r
  created_at timestamptz not null default now()\r
);\r
create unique index if not exists chat_threads_addr on public.chat_threads (shop_id, channel, address) where channel <> 'web';\r
create index if not exists chat_threads_recent on public.chat_threads (shop_id, last_at desc);\r
\r
create table if not exists public.chat_messages (\r
  id bigint generated always as identity primary key,\r
  shop_id uuid not null references public.shops(id) on delete cascade,\r
  thread_id uuid not null references public.chat_threads(id) on delete cascade,\r
  dir text not null check (dir in ('in', 'out', 'bot')),\r
  body text not null check (length(body) between 1 and 4096),\r
  meta jsonb not null default '{}',\r
  status text not null default 'ok',           -- out: sent / delivered / read / failed\r
  ext_id text,                                 -- id del mensaje en WhatsApp o Twilio\r
  created_at timestamptz not null default now()\r
);\r
create index if not exists chat_messages_shop on public.chat_messages (shop_id, id);\r
create index if not exists chat_messages_thread on public.chat_messages (thread_id, id);\r
create unique index if not exists chat_messages_ext on public.chat_messages (shop_id, ext_id) where ext_id is not null;\r
\r
alter table public.chat_threads enable row level security;\r
alter table public.chat_messages enable row level security;\r
drop policy if exists chat_threads_owner on public.chat_threads;\r
create policy chat_threads_owner on public.chat_threads for all to authenticated\r
  using (public.nx_is_owner(shop_id)) with check (public.nx_is_owner(shop_id));\r
drop policy if exists chat_messages_owner on public.chat_messages;\r
create policy chat_messages_owner on public.chat_messages for all to authenticated\r
  using (public.nx_is_owner(shop_id)) with check (public.nx_is_owner(shop_id) and exists (select 1 from public.chat_threads t where t.id = thread_id and t.shop_id = chat_messages.shop_id));\r
revoke all on public.chat_threads, public.chat_messages from anon;\r
grant select, insert, update, delete on public.chat_threads, public.chat_messages to authenticated;\r
\r
-- El panel recibe cada mensaje al instante (Realtime respeta las reglas de arriba).\r
do $$ begin\r
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')\r
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_messages') then\r
    execute 'alter publication supabase_realtime add table public.chat_messages';\r
  end if;\r
end $$;\r
\r
-- Claves nuevas de los canales (solo escritura, como la de Brevo).\r
alter table public.shop_secrets drop constraint if exists shop_secrets_name_check;\r
alter table public.shop_secrets add constraint shop_secrets_name_check check (name in ('brevo_key', 'wompi_integrity', 'wompi_events', 'wa_token', 'wa_app_secret', 'twilio_token'));\r
\r
create or replace function public.set_shop_secret(p_shop uuid, p_name text, p_value text) returns boolean\r
language plpgsql volatile security definer set search_path = public as $$\r
begin\r
  if not public.nx_is_owner(p_shop) then raise exception 'Sin permiso'; end if;\r
  if p_name not in ('brevo_key', 'wompi_integrity', 'wompi_events', 'wa_token', 'wa_app_secret', 'twilio_token') then raise exception 'Clave no válida'; end if;\r
  if coalesce(btrim(p_value), '') = '' then delete from public.shop_secrets where shop_id = p_shop and name = p_name; return false; end if;\r
  if length(p_value) > 600 then raise exception 'Clave demasiado larga'; end if;\r
  if p_name = 'wompi_integrity' and btrim(p_value) !~ '^(test|prod)_integrity_[A-Za-z0-9_-]+$' then raise exception 'El secreto de integridad empieza por test_integrity_ o prod_integrity_'; end if;\r
  if p_name = 'wompi_events' and btrim(p_value) !~ '^(test|prod)_events_[A-Za-z0-9_-]+$' then raise exception 'El secreto de eventos empieza por test_events_ o prod_events_'; end if;\r
  if p_name = 'wa_app_secret' and btrim(p_value) !~ '^[a-f0-9]{32}$' then raise exception 'La clave secreta de la app de Meta tiene 32 letras y números (a-f, 0-9)'; end if;\r
  if p_name = 'twilio_token' and btrim(p_value) !~ '^[a-f0-9]{32}$' then raise exception 'El Auth Token de Twilio tiene 32 letras y números (a-f, 0-9)'; end if;\r
  insert into public.shop_secrets (shop_id, name, value) values (p_shop, p_name, btrim(p_value))\r
    on conflict (shop_id, name) do update set value = excluded.value, updated_at = now();\r
  return true;\r
end $$;\r
\r
-- ---------- Público: chat web ----------\r
create or replace function public.nx_sha(t text) returns text language sql immutable as $$\r
  select encode(sha256(convert_to(coalesce(t, ''), 'UTF8')), 'hex') $$;\r
\r
-- Abre una conversación nueva. Devuelve el id y un token que solo conoce el visitante.\r
create or replace function public.chat_start(p_slug text, p_name text, p_contact jsonb) returns jsonb\r
language plpgsql volatile security definer set search_path = public as $$\r
declare s public.shops; n int; tok text; tid uuid; ph text; em text;\r
begin\r
  select * into s from public.shops where slug = lower(p_slug);\r
  if s.id is null then raise exception 'Tienda no encontrada'; end if;\r
  select count(*) into n from public.chat_threads where shop_id = s.id and channel = 'web' and created_at > now() - interval '10 minutes';\r
  if n >= 60 then raise exception 'Hay muchos chats abiertos en este momento. Intenta en unos minutos o escríbenos por WhatsApp.'; end if;\r
  ph := public.nx_phone(p_contact->>'phone'); em := lower(btrim(coalesce(p_contact->>'email', '')));\r
  tok := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');\r
  insert into public.chat_threads (shop_id, channel, address, secret_hash, name, contact)\r
    values (s.id, 'web', '', public.nx_sha(tok), left(btrim(coalesce(p_name, '')), 80),\r
      jsonb_build_object('phone', case when length(ph) >= 10 then ph else '' end, 'email', case when em ~ '^\\S+@\\S+\\.\\S+$' then left(em, 120) else '' end,\r
        'page', left(coalesce(p_contact->>'page', ''), 200)))\r
    returning id into tid;\r
  return jsonb_build_object('thread', tid, 'token', tok);\r
end $$;\r
\r
create or replace function public.nx_chat_thread(p_slug text, p_thread uuid, p_token text) returns public.chat_threads\r
language sql stable security definer set search_path = public as $$\r
  select t.* from public.chat_threads t join public.shops s on s.id = t.shop_id\r
  where s.slug = lower(p_slug) and t.id = p_thread and t.channel = 'web' and t.secret_hash = public.nx_sha(p_token) and length(coalesce(p_token, '')) >= 32 $$;\r
\r
-- El visitante escribe. p_bot: respuesta automática que el asistente calculó en su navegador\r
-- (queda marcada como «bot»; solo la ve ese visitante y el dueño).\r
create or replace function public.chat_post(p_slug text, p_thread uuid, p_token text, p_text text, p_bot jsonb default null) returns bigint\r
language plpgsql volatile security definer set search_path = public as $$\r
declare t public.chat_threads; n int; mid bigint; b jsonb;\r
begin\r
  t := public.nx_chat_thread(p_slug, p_thread, p_token);\r
  if t.id is null then raise exception 'Chat no encontrado. Recarga la página.'; end if;\r
  if length(btrim(coalesce(p_text, ''))) = 0 then raise exception 'Escribe un mensaje'; end if;\r
  if length(coalesce(p_bot::text, '')) > 6000 then raise exception 'Mensaje demasiado largo'; end if;\r
  select count(*) into n from public.chat_messages where thread_id = t.id and dir = 'in' and created_at > now() - interval '1 minute';\r
  if n >= 15 then raise exception 'Vas muy rápido: espera un momento.'; end if;\r
  insert into public.chat_messages (shop_id, thread_id, dir, body) values (t.shop_id, t.id, 'in', left(btrim(p_text), 2000)) returning id into mid;\r
  for b in select value from jsonb_array_elements(case when jsonb_typeof(p_bot) = 'array' then p_bot else '[]' end) limit 3 loop\r
    if length(btrim(coalesce(b->>'text', ''))) > 0 then\r
      insert into public.chat_messages (shop_id, thread_id, dir, body, meta) values (t.shop_id, t.id, 'bot', left(b->>'text', 2000),\r
        jsonb_build_object('products', coalesce((select jsonb_agg(left(p #>> '{}', 60)) from (select p from jsonb_array_elements(case when jsonb_typeof(b->'products') = 'array' then b->'products' else '[]' end) p\r
          where jsonb_typeof(p) = 'string' limit 6) x), '[]'), 'browser', true));\r
    end if;\r
  end loop;\r
  update public.chat_threads set last_in_at = now(), last_at = now() where id = t.id;\r
  return mid;\r
end $$;\r
\r
-- El visitante trae lo nuevo (respuestas del asesor). Nunca devuelve notas internas: no existen aquí.\r
create or replace function public.chat_poll(p_slug text, p_thread uuid, p_token text, p_after bigint) returns jsonb\r
language plpgsql stable security definer set search_path = public as $$\r
declare t public.chat_threads;\r
begin\r
  t := public.nx_chat_thread(p_slug, p_thread, p_token);\r
  if t.id is null then return null; end if;\r
  return (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'dir', m.dir, 'body', m.body, 'at', m.created_at, 'products', m.meta->'products') order by m.id), '[]')\r
    from (select * from public.chat_messages where thread_id = t.id and id > coalesce(p_after, 0) order by id limit 200) m);\r
end $$;\r
\r
-- ---------- Servidor (Edge Function con llave de servicio): lo que entra por WhatsApp / SMS / correo ----------\r
create or replace function public.nexo_inbound(p_shop uuid, p_channel text, p_address text, p_name text, p_body text, p_ext text, p_meta jsonb) returns bigint\r
language plpgsql volatile security definer set search_path = public as $$\r
declare tid uuid; mid bigint;\r
begin\r
  if p_channel not in ('whatsapp', 'sms', 'email') then raise exception 'canal'; end if;\r
  if coalesce(p_address, '') = '' then raise exception 'sin remitente'; end if;\r
  insert into public.chat_threads as t (shop_id, channel, address, name, last_in_at, last_at)\r
    values (p_shop, p_channel, left(p_address, 120), left(coalesce(p_name, ''), 80), now(), now())\r
    on conflict (shop_id, channel, address) where channel <> 'web'\r
    do update set last_in_at = now(), last_at = now(), name = case when t.name = '' then excluded.name else t.name end\r
    returning id into tid;\r
  insert into public.chat_messages (shop_id, thread_id, dir, body, meta, ext_id)\r
    values (p_shop, tid, 'in', left(coalesce(nullif(btrim(p_body), ''), '[mensaje sin texto]'), 4096), coalesce(p_meta, '{}'), nullif(p_ext, ''))\r
    on conflict (shop_id, ext_id) where ext_id is not null do nothing\r
    returning id into mid;\r
  return mid;\r
end $$;\r
\r
-- Estados de entrega (enviado → entregado → leído). Nunca retrocede.\r
create or replace function public.nexo_status(p_shop uuid, p_ext text, p_status text, p_error text default null) returns boolean\r
language plpgsql volatile security definer set search_path = public as $$\r
begin\r
  update public.chat_messages set status = p_status,\r
    meta = case when p_error is null then meta else meta || jsonb_build_object('error', left(p_error, 300)) end\r
  where shop_id = p_shop and ext_id = p_ext\r
    and (array_position(array['ok', 'sent', 'delivered', 'read'], p_status) > coalesce(array_position(array['ok', 'sent', 'delivered', 'read'], status), 0) or p_status = 'failed');\r
  return found;\r
end $$;\r
\r
-- Hilo para escribirle primero a un cliente (la tienda inicia la conversación).\r
create or replace function public.nexo_thread_for(p_shop uuid, p_channel text, p_address text, p_name text) returns public.chat_threads\r
language plpgsql volatile security definer set search_path = public as $$\r
declare t public.chat_threads;\r
begin\r
  if p_channel not in ('whatsapp', 'sms', 'email') or coalesce(p_address, '') = '' then raise exception 'destino'; end if;\r
  insert into public.chat_threads as x (shop_id, channel, address, name) values (p_shop, p_channel, left(p_address, 120), left(coalesce(p_name, ''), 80))\r
    on conflict (shop_id, channel, address) where channel <> 'web' do update set name = case when x.name = '' then excluded.name else x.name end\r
    returning * into t;\r
  return t;\r
end $$;\r
revoke execute on function public.nexo_thread_for(uuid, text, text, text) from public, anon, authenticated;\r
\r
-- Aviso al celular del dueño (ntfy) cuando un cliente escribe y nadie le ha respondido en 10 min.\r
create or replace function public.nexo_notify() returns trigger\r
language plpgsql volatile security definer set search_path = public as $$\r
declare doc jsonb; topic text; t public.chat_threads; recent int;\r
begin\r
  if new.dir <> 'in' then return new; end if;\r
  select a.data into doc from public.shop_admin a where a.shop_id = new.shop_id;\r
  topic := doc->'settings'->'notify'->>'ntfyTopic';\r
  if not coalesce((doc->'settings'->'notify'->>'enabled')::boolean, false) or coalesce(topic, '') = '' then return new; end if;\r
  select count(*) into recent from public.chat_messages where thread_id = new.thread_id and id < new.id and created_at > now() - interval '10 minutes';\r
  if recent > 0 then return new; end if;\r
  select * into t from public.chat_threads where id = new.thread_id;\r
  begin\r
    perform net.http_post(url := 'https://ntfy.sh/',\r
      body := jsonb_build_object('topic', topic, 'title', 'Mensaje nuevo · ' || case t.channel when 'whatsapp' then 'WhatsApp' when 'sms' then 'SMS' when 'email' then 'Correo' else 'Chat de la tienda' end,\r
        'message', 'Un cliente te escribió. Léelo y respóndelo en el panel o en Nexo.',\r
        'tags', jsonb_build_array('speech_balloon'), 'click', coalesce(doc->'settings'->'notify'->>'clickUrl', '')),\r
      headers := '{"Content-Type": "application/json"}'::jsonb);\r
  exception when others then null; -- el aviso nunca bloquea el mensaje\r
  end;\r
  return new;\r
end $$;\r
drop trigger if exists nexo_notify on public.chat_messages;\r
create trigger nexo_notify after insert on public.chat_messages for each row execute function public.nexo_notify();\r
\r
revoke execute on function public.chat_start(text, text, jsonb), public.chat_post(text, uuid, text, text, jsonb), public.chat_poll(text, uuid, text, bigint),\r
  public.nx_chat_thread(text, uuid, text), public.nexo_inbound(uuid, text, text, text, text, text, jsonb), public.nexo_status(uuid, text, text, text), public.nexo_notify() from public, anon, authenticated;\r
grant execute on function public.chat_start(text, text, jsonb), public.chat_post(text, uuid, text, text, jsonb), public.chat_poll(text, uuid, text, bigint) to anon, authenticated;\r
do $$ begin\r
  if exists (select 1 from pg_roles where rolname = 'service_role') then\r
    execute 'grant execute on function public.nexo_inbound(uuid, text, text, text, text, text, jsonb), public.nexo_status(uuid, text, text, text), public.nexo_thread_for(uuid, text, text, text) to service_role';\r
    execute 'grant select on public.shops, public.shop_admin, public.shop_secrets, public.chat_threads, public.chat_messages to service_role';\r
    execute 'grant insert, update on public.chat_threads, public.chat_messages to service_role';\r
  end if;\r
end $$;\r
\r
-- =====================================================================================\r
-- Nexo v2 · Nexo Web (tipo WhatsApp Web), equipo, cuentas de clientes, QR, tareas, fotos y avisos\r
-- Requiere 2026-12-22-nexo.sql. Se puede correr varias veces. Deshacer: 2026-12-23-nexo-v2-deshacer.sql\r
--\r
-- · Cada tienda tiene un CÓDIGO corto (ej. N3D7KQ) para encontrarla y diferenciar sus chats.\r
-- · Equipo: el dueño invita asesores (enlace o QR). Dueño y asesores leen y responden los chats\r
--   de esa tienda (nx_can_chat). Los asesores NO ven el panel ni los datos del CRM.\r
-- · Clientes con cuenta Nexo: ven todos sus chats con todas las tiendas en un solo lugar.\r
--   Leen sus mensajes con RLS (nunca las notas internas) y escriben con funciones.\r
-- · Inicio con QR (como WhatsApp Web): el computador muestra un QR, el celular con sesión lo\r
--   aprueba y la Edge Function entrega un enlace de un solo uso que solo el computador puede cobrar.\r
-- =====================================================================================\r
\r
-- ---------- Código de tienda ----------\r
create or replace function public.nx_new_code() returns text\r
language plpgsql volatile set search_path = public as $$\r
declare a text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; c text; i int;\r
begin\r
  loop\r
    c := '';\r
    for i in 1..6 loop c := c || substr(a, 1 + floor(random() * length(a))::int, 1); end loop;\r
    exit when not exists (select 1 from public.shops where code = c);\r
  end loop;\r
  return c;\r
end $$;\r
alter table public.shops add column if not exists code text;\r
do $$ declare r record; begin\r
  for r in select id from public.shops where code is null loop\r
    update public.shops set code = public.nx_new_code() where id = r.id;\r
  end loop;\r
end $$;\r
-- Sin valor por defecto: create_shop corre con permisos del cliente y no puede llamar nx_new_code; lo pone el disparador.\r
alter table public.shops alter column code drop default;\r
alter table public.shops alter column code set not null;\r
create unique index if not exists shops_code on public.shops (code);\r
alter table public.shops drop constraint if exists shops_code_check;\r
alter table public.shops add constraint shops_code_check check (code ~ '^[A-HJ-NP-Z2-9]{6}$');\r
-- El código lo pone el servidor y no cambia (nadie puede copiar el de otra tienda).\r
create or replace function public.nx_code_lock() returns trigger language plpgsql security definer set search_path = public as $$\r
begin\r
  if tg_op = 'INSERT' then new.code := public.nx_new_code();\r
  elsif new.code is distinct from old.code then raise exception 'El código de la tienda no se puede cambiar'; end if;\r
  return new;\r
end $$;\r
drop trigger if exists nx_code_lock on public.shops;\r
create trigger nx_code_lock before insert or update on public.shops for each row execute function public.nx_code_lock();\r
\r
-- ---------- Equipo ----------\r
create table if not exists public.shop_members (\r
  shop_id uuid not null references public.shops(id) on delete cascade,\r
  user_id uuid not null references auth.users(id) on delete cascade,\r
  role text not null default 'agente' check (role in ('admin', 'agente')),\r
  name text not null default '' check (length(name) <= 60),\r
  email text not null default '',\r
  created_at timestamptz not null default now(),\r
  primary key (shop_id, user_id)\r
);\r
create index if not exists shop_members_user on public.shop_members (user_id);\r
\r
create or replace function public.nx_can_chat(p_shop uuid) returns boolean\r
language sql stable security definer set search_path = public as $$\r
  select exists (select 1 from public.shops where id = p_shop and owner_id = auth.uid())\r
      or exists (select 1 from public.shop_members where shop_id = p_shop and user_id = auth.uid()) $$;\r
\r
-- Rol en la tienda: 'dueño', 'admin', 'agente' o '' (nunca null, para que los «not in» sí frenen).\r
create or replace function public.nx_shop_role(p_shop uuid) returns text\r
language sql stable security definer set search_path = public as $$\r
  select coalesce(case when exists (select 1 from public.shops where id = p_shop and owner_id = auth.uid()) then 'dueño'\r
    else (select role from public.shop_members where shop_id = p_shop and user_id = auth.uid()) end, '') $$;\r
\r
-- ¿Este chat es del cliente con sesión? (sin pasar por las reglas de chat_threads)\r
create or replace function public.nx_my_thread(p_thread uuid) returns boolean\r
language plpgsql stable security definer set search_path = public as $$\r
begin return exists (select 1 from public.chat_threads where id = p_thread and customer_id = auth.uid() and auth.uid() is not null); end $$;\r
\r
alter table public.shop_members enable row level security;\r
drop policy if exists shop_members_read on public.shop_members;\r
create policy shop_members_read on public.shop_members for select to authenticated using (public.nx_can_chat(shop_id));\r
revoke all on public.shop_members from anon, authenticated;\r
grant select on public.shop_members to authenticated;\r
\r
create table if not exists public.shop_invites (\r
  id uuid primary key default gen_random_uuid(),\r
  shop_id uuid not null references public.shops(id) on delete cascade,\r
  token_hash text not null unique,\r
  role text not null default 'agente' check (role in ('admin', 'agente')),\r
  name text not null default '' check (length(name) <= 60),\r
  created_at timestamptz not null default now(),\r
  expires_at timestamptz not null default now() + interval '7 days',\r
  used_by uuid references auth.users(id) on delete set null,\r
  used_at timestamptz\r
);\r
alter table public.shop_invites add column if not exists created_by uuid default auth.uid() references auth.users(id) on delete cascade;\r
alter table public.shop_invites enable row level security;\r
revoke all on public.shop_invites from anon, authenticated;\r
\r
-- ---------- Perfil del usuario de Nexo (clientes y equipo) ----------\r
create table if not exists public.nexo_profiles (\r
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,\r
  name text not null default '' check (length(name) <= 60),\r
  phone text not null default '' check (length(phone) <= 20),\r
  updated_at timestamptz not null default now()\r
);\r
alter table public.nexo_profiles enable row level security;\r
drop policy if exists nexo_profiles_own on public.nexo_profiles;\r
create policy nexo_profiles_own on public.nexo_profiles for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());\r
revoke all on public.nexo_profiles from anon;\r
grant select, insert, update on public.nexo_profiles to authenticated;\r
\r
-- ---------- Conversaciones: estado, asignado, etiquetas, cliente con cuenta, no leídos ----------\r
alter table public.chat_threads drop constraint if exists chat_threads_channel_check;\r
alter table public.chat_threads add constraint chat_threads_channel_check check (channel in ('web', 'whatsapp', 'sms', 'email', 'messenger', 'instagram'));\r
alter table public.chat_threads add column if not exists status text not null default 'abierto';\r
alter table public.chat_threads drop constraint if exists chat_threads_status_check;\r
alter table public.chat_threads add constraint chat_threads_status_check check (status in ('abierto', 'pendiente', 'cerrado'));\r
alter table public.chat_threads add column if not exists assignee uuid references auth.users(id) on delete set null;\r
alter table public.chat_threads add column if not exists tags text[] not null default '{}';\r
alter table public.chat_threads add column if not exists pinned boolean not null default false;\r
alter table public.chat_threads add column if not exists customer_id uuid references auth.users(id) on delete set null;\r
alter table public.chat_threads add column if not exists unread int not null default 0;\r
alter table public.chat_threads add column if not exists cust_unread int not null default 0;\r
alter table public.chat_threads add column if not exists last_preview text not null default '';\r
alter table public.chat_threads drop constraint if exists chat_threads_tags_check;\r
alter table public.chat_threads add constraint chat_threads_tags_check check (cardinality(tags) <= 12);\r
create unique index if not exists chat_threads_customer on public.chat_threads (shop_id, customer_id) where customer_id is not null and channel = 'web';\r
create index if not exists chat_threads_cust on public.chat_threads (customer_id, last_at desc) where customer_id is not null;\r
\r
-- Solo se asigna a alguien del equipo de esa tienda (dueño o miembro).\r
create or replace function public.nexo_assignee_check() returns trigger\r
language plpgsql security definer set search_path = public as $$\r
begin\r
  if new.assignee is not null and new.assignee is distinct from old.assignee\r
     and not exists (select 1 from public.shops where id = new.shop_id and owner_id = new.assignee)\r
     and not exists (select 1 from public.shop_members where shop_id = new.shop_id and user_id = new.assignee) then\r
    raise exception 'Solo puedes asignar el chat a alguien del equipo';\r
  end if;\r
  return new;\r
end $$;\r
drop trigger if exists nexo_assignee_check on public.chat_threads;\r
create trigger nexo_assignee_check before update of assignee on public.chat_threads for each row execute function public.nexo_assignee_check();\r
\r
-- El equipo solo cambia lo de atención (nunca de tienda, canal, dirección ni cliente).\r
revoke insert, update, delete on public.chat_threads from authenticated;\r
grant update (name, contact, status, assignee, tags, pinned, unread) on public.chat_threads to authenticated;\r
\r
-- ---------- Mensajes: notas internas, quién envió, respuesta citada, reacciones ----------\r
alter table public.chat_messages drop constraint if exists chat_messages_dir_check;\r
alter table public.chat_messages add constraint chat_messages_dir_check check (dir in ('in', 'out', 'bot', 'note'));\r
alter table public.chat_messages add column if not exists sender uuid default auth.uid() references auth.users(id) on delete set null;\r
alter table public.chat_messages add column if not exists reply_to bigint;\r
alter table public.chat_messages add column if not exists reaction text not null default '' check (length(reaction) <= 16);\r
revoke insert, update, delete on public.chat_messages from authenticated;\r
grant insert (shop_id, thread_id, dir, body, meta, status, reply_to) on public.chat_messages to authenticated;\r
grant update (reaction) on public.chat_messages to authenticated;\r
\r
-- Dueño y equipo (antes solo el dueño).\r
drop policy if exists chat_threads_owner on public.chat_threads;\r
create policy chat_threads_owner on public.chat_threads for all to authenticated\r
  using (public.nx_can_chat(shop_id)) with check (public.nx_can_chat(shop_id));\r
drop policy if exists chat_messages_owner on public.chat_messages;\r
create policy chat_messages_owner on public.chat_messages for all to authenticated\r
  using (public.nx_can_chat(shop_id))\r
  with check (public.nx_can_chat(shop_id) and dir in ('out', 'note') and exists (select 1 from public.chat_threads t where t.id = thread_id and t.shop_id = chat_messages.shop_id));\r
-- El cliente con cuenta lee sus mensajes (nunca las notas internas). Así también le llega Realtime.\r
drop policy if exists chat_messages_customer on public.chat_messages;\r
create policy chat_messages_customer on public.chat_messages for select to authenticated\r
  using (dir <> 'note' and public.nx_my_thread(thread_id));\r
\r
-- No leídos y vista previa, en el servidor (sirve igual para panel, Nexo Web y el cliente).\r
create or replace function public.nexo_touch() returns trigger\r
language plpgsql volatile security definer set search_path = public as $$\r
declare prev text;\r
begin\r
  if new.dir = 'note' then return new; end if;\r
  prev := left(regexp_replace(new.body, '\\s+', ' ', 'g'), 120);\r
  if new.dir = 'in' then\r
    update public.chat_threads set unread = unread + 1, last_preview = prev, last_at = now(), last_in_at = now(),\r
      status = case when status = 'cerrado' then 'abierto' else status end where id = new.thread_id;\r
  else\r
    update public.chat_threads set cust_unread = cust_unread + 1, last_preview = prev, last_at = now(),\r
      unread = case when new.dir = 'out' then 0 else unread end where id = new.thread_id;\r
  end if;\r
  return new;\r
end $$;\r
drop trigger if exists nexo_touch on public.chat_messages;\r
create trigger nexo_touch after insert on public.chat_messages for each row execute function public.nexo_touch();\r
\r
-- El chat web público nunca devuelve notas internas; ahora incluye fotos y archivos.\r
create or replace function public.chat_poll(p_slug text, p_thread uuid, p_token text, p_after bigint) returns jsonb\r
language plpgsql stable security definer set search_path = public as $$\r
declare t public.chat_threads;\r
begin\r
  t := public.nx_chat_thread(p_slug, p_thread, p_token);\r
  if t.id is null then return null; end if;\r
  return (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'dir', m.dir, 'body', m.body, 'at', m.created_at, 'products', m.meta->'products', 'media', m.meta->'media', 'status', m.status) order by m.id), '[]')\r
    from (select * from public.chat_messages where thread_id = t.id and dir <> 'note' and id > coalesce(p_after, 0) order by id limit 200) m);\r
end $$;\r
\r
-- Lo que entra por canales externos (ahora también Messenger e Instagram).\r
create or replace function public.nexo_inbound(p_shop uuid, p_channel text, p_address text, p_name text, p_body text, p_ext text, p_meta jsonb) returns bigint\r
language plpgsql volatile security definer set search_path = public as $$\r
declare tid uuid; mid bigint;\r
begin\r
  if p_channel not in ('whatsapp', 'sms', 'email', 'messenger', 'instagram') then raise exception 'canal'; end if;\r
  if coalesce(p_address, '') = '' then raise exception 'sin remitente'; end if;\r
  insert into public.chat_threads as t (shop_id, channel, address, name, last_in_at, last_at)\r
    values (p_shop, p_channel, left(p_address, 120), left(coalesce(p_name, ''), 80), now(), now())\r
    on conflict (shop_id, channel, address) where channel <> 'web'\r
    do update set last_in_at = now(), last_at = now(), name = case when t.name = '' then excluded.name else t.name end\r
    returning id into tid;\r
  insert into public.chat_messages (shop_id, thread_id, dir, body, meta, ext_id, sender)\r
    values (p_shop, tid, 'in', left(coalesce(nullif(btrim(p_body), ''), '[mensaje sin texto]'), 4096), coalesce(p_meta, '{}'), nullif(p_ext, ''), null)\r
    on conflict (shop_id, ext_id) where ext_id is not null do nothing\r
    returning id into mid;\r
  return mid;\r
end $$;\r
\r
create or replace function public.nexo_thread_for(p_shop uuid, p_channel text, p_address text, p_name text) returns public.chat_threads\r
language plpgsql volatile security definer set search_path = public as $$\r
declare t public.chat_threads;\r
begin\r
  if p_channel not in ('whatsapp', 'sms', 'email', 'messenger', 'instagram') or coalesce(p_address, '') = '' then raise exception 'destino'; end if;\r
  insert into public.chat_threads as x (shop_id, channel, address, name) values (p_shop, p_channel, left(p_address, 120), left(coalesce(p_name, ''), 80))\r
    on conflict (shop_id, channel, address) where channel <> 'web' do update set name = case when x.name = '' then excluded.name else x.name end\r
    returning * into t;\r
  return t;\r
end $$;\r
revoke execute on function public.nexo_thread_for(uuid, text, text, text) from public, anon, authenticated;\r
\r
-- ---------- Tareas y respuestas rápidas del equipo ----------\r
create table if not exists public.chat_tasks (\r
  id uuid primary key default gen_random_uuid(),\r
  shop_id uuid not null references public.shops(id) on delete cascade,\r
  thread_id uuid references public.chat_threads(id) on delete set null,\r
  title text not null check (length(title) between 1 and 200),\r
  notes text not null default '' check (length(notes) <= 2000),\r
  due_at timestamptz,\r
  done boolean not null default false,\r
  done_at timestamptz,\r
  assignee uuid references auth.users(id) on delete set null,\r
  created_by uuid default auth.uid() references auth.users(id) on delete set null,\r
  created_at timestamptz not null default now()\r
);\r
create index if not exists chat_tasks_shop on public.chat_tasks (shop_id, done, due_at);\r
alter table public.chat_tasks enable row level security;\r
drop policy if exists chat_tasks_team on public.chat_tasks;\r
create policy chat_tasks_team on public.chat_tasks for all to authenticated using (public.nx_can_chat(shop_id))\r
  with check (public.nx_can_chat(shop_id) and (thread_id is null or exists (select 1 from public.chat_threads t where t.id = thread_id and t.shop_id = chat_tasks.shop_id)));\r
revoke all on public.chat_tasks from anon;\r
grant select, insert, update, delete on public.chat_tasks to authenticated;\r
\r
create table if not exists public.chat_quick (\r
  id uuid primary key default gen_random_uuid(),\r
  shop_id uuid not null references public.shops(id) on delete cascade,\r
  shortcut text not null check (shortcut ~ '^[a-z0-9_-]{1,24}$'),\r
  body text not null check (length(body) between 1 and 1000),\r
  created_at timestamptz not null default now(),\r
  unique (shop_id, shortcut)\r
);\r
alter table public.chat_quick enable row level security;\r
drop policy if exists chat_quick_team on public.chat_quick;\r
create policy chat_quick_team on public.chat_quick for all to authenticated using (public.nx_can_chat(shop_id)) with check (public.nx_can_chat(shop_id));\r
revoke all on public.chat_quick from anon;\r
grant select, insert, update, delete on public.chat_quick to authenticated;\r
\r
-- ---------- Avisos push (celular y computador) ----------\r
create table if not exists public.nexo_push (\r
  id bigint generated always as identity primary key,\r
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,\r
  endpoint text not null unique check (length(endpoint) <= 800\r
    and endpoint ~ '^https://(fcm\\.googleapis\\.com|updates\\.push\\.services\\.mozilla\\.com|([a-z0-9-]+\\.)*push\\.apple\\.com|([a-z0-9-]+\\.)*notify\\.windows\\.com)/'),\r
  p256dh text not null check (length(p256dh) <= 200),\r
  auth text not null check (length(auth) <= 100),\r
  created_at timestamptz not null default now()\r
);\r
alter table public.nexo_push enable row level security;\r
drop policy if exists nexo_push_own on public.nexo_push;\r
create policy nexo_push_own on public.nexo_push for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());\r
revoke all on public.nexo_push from anon;\r
grant select, insert, delete on public.nexo_push to authenticated;\r
\r
-- Secreto interno: la base le avisa a la Edge Function (avisos push e IA) firmando con él.\r
create table if not exists public.nexo_internal (id int primary key check (id = 1), secret text not null);\r
insert into public.nexo_internal (id, secret) values (1, replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')) on conflict (id) do nothing;\r
alter table public.nexo_internal enable row level security;\r
revoke all on public.nexo_internal from anon, authenticated;\r
\r
-- Cada mensaje de cliente despierta a la Edge Function (avisos push + IA en el servidor).\r
create or replace function public.nexo_wake() returns trigger\r
language plpgsql volatile security definer set search_path = public as $$\r
declare k text; base text;\r
begin\r
  if new.dir = 'note' then return new; end if;\r
  -- Respuestas de la tienda: solo si el cliente tiene cuenta (para avisarle a su celular).\r
  if new.dir <> 'in' and not exists (select 1 from public.chat_threads where id = new.thread_id and customer_id is not null) then return new; end if;\r
  select secret into k from public.nexo_internal where id = 1;\r
  base := current_setting('app.nexo_url', true);\r
  if coalesce(base, '') = '' then base := (select value from public.nexo_settings where key = 'functions_url'); end if;\r
  if coalesce(base, '') = '' or k is null then return new; end if;\r
  begin\r
    perform net.http_post(url := base || '/nexo?canal=interno', body := jsonb_build_object('message', new.id),\r
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-nexo-internal', k));\r
  exception when others then null;\r
  end;\r
  return new;\r
end $$;\r
create table if not exists public.nexo_settings (key text primary key, value text not null);\r
alter table public.nexo_settings enable row level security;\r
revoke all on public.nexo_settings from anon, authenticated;\r
drop trigger if exists nexo_wake on public.chat_messages;\r
create trigger nexo_wake after insert on public.chat_messages for each row execute function public.nexo_wake();\r
\r
-- ---------- Inicio con QR ----------\r
create table if not exists public.nexo_qr (\r
  id uuid primary key default gen_random_uuid(),\r
  secret_hash text not null,\r
  ua text not null default '',\r
  created_at timestamptz not null default now(),\r
  seen boolean not null default false,\r
  approved_by uuid references auth.users(id) on delete cascade,\r
  token_hash text,\r
  done boolean not null default false\r
);\r
alter table public.nexo_qr enable row level security;\r
revoke all on public.nexo_qr from anon, authenticated;\r
\r
-- El computador pide un QR. Devuelve el id (va en el QR) y un secreto (solo lo guarda el computador).\r
create or replace function public.nexo_qr_new(p_ua text) returns jsonb\r
language plpgsql volatile security definer set search_path = public as $$\r
declare sec text; qid uuid; n int;\r
begin\r
  delete from public.nexo_qr where created_at < now() - interval '1 hour';\r
  select count(*) into n from public.nexo_qr where created_at > now() - interval '1 minute';\r
  if n >= 120 then raise exception 'Muchos códigos a la vez. Intenta en un minuto.'; end if;\r
  sec := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');\r
  insert into public.nexo_qr (secret_hash, ua) values (public.nx_sha(sec), left(coalesce(p_ua, ''), 160)) returning id into qid;\r
  return jsonb_build_object('id', qid, 'secret', sec);\r
end $$;\r
\r
-- El computador pregunta si ya lo aprobaron. El enlace de un solo uso sale UNA vez.\r
create or replace function public.nexo_qr_poll(p_id uuid, p_secret text) returns jsonb\r
language plpgsql volatile security definer set search_path = public as $$\r
declare q public.nexo_qr; tok text;\r
begin\r
  select * into q from public.nexo_qr where id = p_id and secret_hash = public.nx_sha(p_secret) and length(coalesce(p_secret, '')) >= 32;\r
  if q.id is null or q.done then return jsonb_build_object('estado', 'vencido'); end if;\r
  if q.token_hash is not null then\r
    tok := q.token_hash;\r
    update public.nexo_qr set token_hash = null, done = true where id = q.id;\r
    return jsonb_build_object('estado', 'listo', 'token_hash', tok);\r
  end if;\r
  if q.created_at < now() - interval '3 minutes' then return jsonb_build_object('estado', 'vencido'); end if;\r
  return jsonb_build_object('estado', case when q.seen then 'escaneado' else 'esperando' end);\r
end $$;\r
\r
-- El celular (con sesión) abre el QR: ve en qué navegador va a entrar antes de aprobar.\r
create or replace function public.nexo_qr_info(p_id uuid) returns jsonb\r
language plpgsql volatile security definer set search_path = public as $$\r
declare q public.nexo_qr;\r
begin\r
  if auth.uid() is null then raise exception 'Inicia sesión primero'; end if;\r
  select * into q from public.nexo_qr where id = p_id;\r
  if q.id is null or q.done or q.approved_by is not null or q.created_at < now() - interval '3 minutes' then return jsonb_build_object('ok', false); end if;\r
  update public.nexo_qr set seen = true where id = q.id;\r
  return jsonb_build_object('ok', true, 'ua', q.ua, 'at', q.created_at);\r
end $$;\r
\r
-- Solo la Edge Function (llave de servicio) guarda el enlace aprobado.\r
create or replace function public.nexo_qr_set(p_id uuid, p_user uuid, p_hash text) returns boolean\r
language plpgsql volatile security definer set search_path = public as $$\r
begin\r
  update public.nexo_qr set approved_by = p_user, token_hash = p_hash\r
    where id = p_id and approved_by is null and not done and created_at > now() - interval '3 minutes';\r
  return found;\r
end $$;\r
\r
-- ---------- Tiendas del usuario y equipo ----------\r
create or replace function public.nexo_my_shops() returns jsonb\r
language sql stable security definer set search_path = public as $$\r
  select coalesce(jsonb_agg(x order by x->>'name'), '[]') from (\r
    select jsonb_build_object('id', s.id, 'slug', s.slug, 'name', s.name, 'code', s.code, 'role', 'dueño') x from public.shops s where s.owner_id = auth.uid()\r
    union all\r
    select jsonb_build_object('id', s.id, 'slug', s.slug, 'name', s.name, 'code', s.code, 'role', m.role) from public.shop_members m join public.shops s on s.id = m.shop_id where m.user_id = auth.uid()\r
  ) q $$;\r
\r
-- Busca una tienda por su código (o su dirección) para escribirle.\r
create or replace function public.nexo_shop_by_code(p_code text) returns jsonb\r
language sql stable security definer set search_path = public as $$\r
  select jsonb_build_object('slug', slug, 'name', name, 'code', code) from public.shops\r
  where code = upper(btrim(coalesce(p_code, ''))) or slug = lower(btrim(coalesce(p_code, '')))\r
  order by (code = upper(btrim(coalesce(p_code, '')))) desc limit 1 $$;\r
\r
create or replace function public.nexo_team(p_shop uuid) returns jsonb\r
language plpgsql stable security definer set search_path = public as $$\r
declare own uuid;\r
begin\r
  if not public.nx_can_chat(p_shop) then raise exception 'Sin permiso'; end if;\r
  select owner_id into own from public.shops where id = p_shop;\r
  return jsonb_build_object(\r
    'members', (select coalesce(jsonb_agg(jsonb_build_object('user_id', u.id, 'role', 'dueño', 'name', coalesce(nullif(p.name, ''), split_part(u.email, '@', 1)), 'email', u.email)), '[]')\r
                from auth.users u left join public.nexo_profiles p on p.user_id = u.id where u.id = own)\r
             || (select coalesce(jsonb_agg(jsonb_build_object('user_id', m.user_id, 'role', m.role, 'name', coalesce(nullif(m.name, ''), nullif(p.name, ''), split_part(m.email, '@', 1)), 'email', m.email) order by m.created_at), '[]')\r
                from public.shop_members m left join public.nexo_profiles p on p.user_id = m.user_id where m.shop_id = p_shop),\r
    'invites', case when public.nx_shop_role(p_shop) in ('dueño', 'admin') then\r
                (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'role', i.role, 'name', i.name, 'expires_at', i.expires_at) order by i.created_at desc), '[]')\r
                 from public.shop_invites i where i.shop_id = p_shop and i.used_at is null and i.expires_at > now()) else '[]' end);\r
end $$;\r
\r
-- El dueño (o un admin) crea una invitación. El enlace lleva un token; en la base queda su SHA-256.\r
create or replace function public.nexo_invite_create(p_shop uuid, p_role text, p_name text) returns text\r
language plpgsql volatile security definer set search_path = public as $$\r
declare tok text; n int;\r
begin\r
  if public.nx_shop_role(p_shop) not in ('dueño', 'admin') then raise exception 'Solo el dueño o un administrador invita al equipo'; end if;\r
  if p_role not in ('admin', 'agente') then raise exception 'Rol no válido'; end if;\r
  if p_role = 'admin' and public.nx_shop_role(p_shop) <> 'dueño' then raise exception 'Solo el dueño crea administradores'; end if;\r
  select count(*) into n from public.shop_invites where shop_id = p_shop and used_at is null and expires_at > now();\r
  if n >= 30 then raise exception 'Tienes muchas invitaciones abiertas: borra alguna primero'; end if;\r
  select count(*) into n from public.shop_members where shop_id = p_shop;\r
  if n >= 50 then raise exception 'El equipo llegó al máximo de 50 personas'; end if;\r
  tok := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');\r
  insert into public.shop_invites (shop_id, token_hash, role, name) values (p_shop, public.nx_sha(tok), p_role, left(btrim(coalesce(p_name, '')), 60));\r
  return tok;\r
end $$;\r
\r
create or replace function public.nexo_invite_info(p_token text) returns jsonb\r
language sql stable security definer set search_path = public as $$\r
  select jsonb_build_object('shop', s.name, 'code', s.code, 'role', i.role) from public.shop_invites i join public.shops s on s.id = i.shop_id\r
  where i.token_hash = public.nx_sha(p_token) and i.used_at is null and i.expires_at > now() and length(coalesce(p_token, '')) >= 32 $$;\r
\r
create or replace function public.nexo_invite_accept(p_token text) returns jsonb\r
language plpgsql volatile security definer set search_path = public as $$\r
declare i public.shop_invites; em text;\r
begin\r
  if auth.uid() is null then raise exception 'Inicia sesión primero'; end if;\r
  select * into i from public.shop_invites where token_hash = public.nx_sha(p_token) and used_at is null and expires_at > now() and length(coalesce(p_token, '')) >= 32 for update;\r
  if i.id is null then raise exception 'La invitación venció o ya se usó. Pide una nueva.'; end if;\r
  if exists (select 1 from public.shops where id = i.shop_id and owner_id = auth.uid()) then raise exception 'Ya eres el dueño de esta tienda'; end if;\r
  -- Quien invitó debe seguir siendo dueño o administrador (si lo sacaron, su invitación no vale).\r
  if i.created_by is not null and public.nexo_srv_role(i.shop_id, i.created_by) not in ('dueño', 'admin') then raise exception 'La invitación venció o ya se usó. Pide una nueva.'; end if;\r
  select email into em from auth.users where id = auth.uid();\r
  insert into public.shop_members (shop_id, user_id, role, name, email) values (i.shop_id, auth.uid(), i.role, i.name, coalesce(em, ''))\r
    on conflict (shop_id, user_id) do update set role = excluded.role;\r
  update public.shop_invites set used_by = auth.uid(), used_at = now() where id = i.id;\r
  return jsonb_build_object('shop', i.shop_id);\r
end $$;\r
\r
create or replace function public.nexo_invite_revoke(p_shop uuid, p_id uuid) returns boolean\r
language plpgsql volatile security definer set search_path = public as $$\r
begin\r
  if public.nx_shop_role(p_shop) not in ('dueño', 'admin') then raise exception 'Sin permiso'; end if;\r
  delete from public.shop_invites where id = p_id and shop_id = p_shop;\r
  return found;\r
end $$;\r
\r
-- El dueño quita a alguien (un admin quita asesores); cualquiera puede salirse.\r
create or replace function public.nexo_member_remove(p_shop uuid, p_user uuid) returns boolean\r
language plpgsql volatile security definer set search_path = public as $$\r
declare me text; target text;\r
begin\r
  me := public.nx_shop_role(p_shop);\r
  select role into target from public.shop_members where shop_id = p_shop and user_id = p_user;\r
  if target is null then return false; end if;\r
  if not (p_user = auth.uid() or me = 'dueño' or (me = 'admin' and target = 'agente')) then raise exception 'Sin permiso'; end if;\r
  delete from public.shop_members where shop_id = p_shop and user_id = p_user;\r
  delete from public.shop_invites where shop_id = p_shop and created_by = p_user and used_at is null;\r
  update public.chat_threads set assignee = null where shop_id = p_shop and assignee = p_user;\r
  return true;\r
end $$;\r
\r
-- ---------- Cliente con cuenta Nexo ----------\r
create or replace function public.nexo_me_threads() returns jsonb\r
language sql stable security definer set search_path = public as $$\r
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'shop', s.name, 'code', s.code, 'slug', s.slug, 'preview', t.last_preview,\r
    'at', t.last_at, 'unread', t.cust_unread, 'status', t.status) order by t.last_at desc), '[]')\r
  from public.chat_threads t join public.shops s on s.id = t.shop_id where t.customer_id = auth.uid() $$;\r
\r
create or replace function public.nexo_me_start(p_code text) returns uuid\r
language plpgsql volatile security definer set search_path = public as $$\r
declare s public.shops; tid uuid; em text; nm text; n int;\r
begin\r
  if auth.uid() is null then raise exception 'Inicia sesión primero'; end if;\r
  select * into s from public.shops where code = upper(btrim(coalesce(p_code, ''))) or slug = lower(btrim(coalesce(p_code, '')))\r
    order by (code = upper(btrim(coalesce(p_code, '')))) desc limit 1;\r
  if s.id is null then raise exception 'No encontramos una tienda con ese código'; end if;\r
  select id into tid from public.chat_threads where shop_id = s.id and customer_id = auth.uid() and channel = 'web';\r
  if tid is not null then return tid; end if;\r
  select count(*) into n from public.chat_threads where customer_id = auth.uid() and created_at > now() - interval '1 hour';\r
  if n >= 20 then raise exception 'Abriste muchos chats seguidos. Intenta más tarde.'; end if;\r
  select email into em from auth.users where id = auth.uid();\r
  select name into nm from public.nexo_profiles where user_id = auth.uid();\r
  insert into public.chat_threads (shop_id, channel, address, name, contact, customer_id)\r
    values (s.id, 'web', '', left(coalesce(nullif(nm, ''), split_part(coalesce(em, ''), '@', 1)), 80),\r
      jsonb_build_object('email', coalesce(em, ''), 'account', true, 'phone', coalesce((select phone from public.nexo_profiles where user_id = auth.uid()), '')), auth.uid())\r
    returning id into tid;\r
  return tid;\r
end $$;\r
\r
create or replace function public.nexo_me_post(p_thread uuid, p_text text, p_reply bigint default null) returns bigint\r
language plpgsql volatile security definer set search_path = public as $$\r
declare t public.chat_threads; n int; mid bigint;\r
begin\r
  select * into t from public.chat_threads where id = p_thread and customer_id = auth.uid() and auth.uid() is not null;\r
  if t.id is null then raise exception 'Chat no encontrado'; end if;\r
  if length(btrim(coalesce(p_text, ''))) = 0 then raise exception 'Escribe un mensaje'; end if;\r
  select count(*) into n from public.chat_messages where thread_id = t.id and dir = 'in' and created_at > now() - interval '1 minute';\r
  if n >= 15 then raise exception 'Vas muy rápido: espera un momento.'; end if;\r
  insert into public.chat_messages (shop_id, thread_id, dir, body, reply_to, sender, meta)\r
    values (t.shop_id, t.id, 'in', left(btrim(p_text), 2000),\r
      (select id from public.chat_messages where id = p_reply and thread_id = t.id and dir <> 'note'), auth.uid(), '{"account":true}')\r
    returning id into mid;\r
  return mid;\r
end $$;\r
\r
create or replace function public.nexo_me_read(p_thread uuid) returns boolean\r
language sql volatile security definer set search_path = public as $$\r
  update public.chat_threads set cust_unread = 0 where id = p_thread and customer_id = auth.uid() returning true $$;\r
\r
-- Pasa un chat que empezó en la tienda (sin cuenta) a la cuenta del cliente.\r
create or replace function public.chat_claim(p_slug text, p_thread uuid, p_token text) returns uuid\r
language plpgsql volatile security definer set search_path = public as $$\r
declare t public.chat_threads; other uuid; em text;\r
begin\r
  if auth.uid() is null then raise exception 'Inicia sesión primero'; end if;\r
  t := public.nx_chat_thread(p_slug, p_thread, p_token);\r
  if t.id is null then raise exception 'Chat no encontrado'; end if;\r
  if t.customer_id = auth.uid() then return t.id; end if;\r
  if t.customer_id is not null then raise exception 'Este chat ya pertenece a otra cuenta'; end if;\r
  select id into other from public.chat_threads where shop_id = t.shop_id and customer_id = auth.uid() and channel = 'web';\r
  if other is not null then\r
    update public.chat_messages set thread_id = other where thread_id = t.id;\r
    delete from public.chat_threads where id = t.id;\r
    return other;\r
  end if;\r
  select email into em from auth.users where id = auth.uid();\r
  -- El token del navegador deja de servir: desde ahora el chat solo se abre con la cuenta.\r
  update public.chat_threads set customer_id = auth.uid(), secret_hash = null, contact = contact || jsonb_build_object('account', true, 'email', coalesce(em, '')) where id = t.id;\r
  return t.id;\r
end $$;\r
\r
-- ---------- Fotos y archivos (Storage privado) ----------\r
create or replace function public.nx_try_uuid(t text) returns uuid language plpgsql immutable as $$\r
begin return t::uuid; exception when others then return null; end $$;\r
\r
do $$ begin\r
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then\r
    insert into storage.buckets (id, name, public, file_size_limit)\r
      values ('nexo-media', 'nexo-media', false, 16777216) on conflict (id) do nothing;\r
    -- El equipo solo lee y sube archivos nuevos: nadie puede borrar ni reemplazar las fotos de un chat.\r
    execute 'drop policy if exists nexo_media_team on storage.objects';\r
    execute 'drop policy if exists nexo_media_team_read on storage.objects';\r
    execute $p$create policy nexo_media_team_read on storage.objects for select to authenticated\r
      using (bucket_id = 'nexo-media' and public.nx_can_chat(public.nx_try_uuid((storage.foldername(name))[1])))$p$;\r
    execute 'drop policy if exists nexo_media_team_insert on storage.objects';\r
    execute $p$create policy nexo_media_team_insert on storage.objects for insert to authenticated\r
      with check (bucket_id = 'nexo-media' and public.nx_can_chat(public.nx_try_uuid((storage.foldername(name))[1])))$p$;\r
    execute 'drop policy if exists nexo_media_customer on storage.objects';\r
    execute $p$create policy nexo_media_customer on storage.objects for select to authenticated\r
      using (bucket_id = 'nexo-media' and public.nx_my_thread(public.nx_try_uuid((storage.foldername(name))[2]))\r
        and exists (select 1 from public.chat_threads t where t.id = public.nx_try_uuid((storage.foldername(name))[2]) and t.shop_id = public.nx_try_uuid((storage.foldername(name))[1]) and public.nx_my_thread(t.id)))$p$;\r
  end if;\r
end $$;\r
\r
-- ---------- Realtime: también hilos (no leídos, asignado) y tareas ----------\r
do $$ begin\r
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then\r
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_threads') then\r
      execute 'alter publication supabase_realtime add table public.chat_threads'; end if;\r
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_tasks') then\r
      execute 'alter publication supabase_realtime add table public.chat_tasks'; end if;\r
  end if;\r
end $$;\r
\r
-- ---------- Claves nuevas: página de Facebook (Messenger/Instagram) e IA ----------\r
alter table public.shop_secrets drop constraint if exists shop_secrets_name_check;\r
alter table public.shop_secrets add constraint shop_secrets_name_check check (name in ('brevo_key', 'wompi_integrity', 'wompi_events', 'wa_token', 'wa_app_secret', 'twilio_token', 'fb_page_token', 'ai_key'));\r
\r
create or replace function public.set_shop_secret(p_shop uuid, p_name text, p_value text) returns boolean\r
language plpgsql volatile security definer set search_path = public as $$\r
begin\r
  if not public.nx_is_owner(p_shop) then raise exception 'Sin permiso'; end if;\r
  if p_name not in ('brevo_key', 'wompi_integrity', 'wompi_events', 'wa_token', 'wa_app_secret', 'twilio_token', 'fb_page_token', 'ai_key') then raise exception 'Clave no válida'; end if;\r
  if coalesce(btrim(p_value), '') = '' then delete from public.shop_secrets where shop_id = p_shop and name = p_name; return false; end if;\r
  if length(p_value) > 600 then raise exception 'Clave demasiado larga'; end if;\r
  if p_name = 'wompi_integrity' and btrim(p_value) !~ '^(test|prod)_integrity_[A-Za-z0-9_-]+$' then raise exception 'El secreto de integridad empieza por test_integrity_ o prod_integrity_'; end if;\r
  if p_name = 'wompi_events' and btrim(p_value) !~ '^(test|prod)_events_[A-Za-z0-9_-]+$' then raise exception 'El secreto de eventos empieza por test_events_ o prod_events_'; end if;\r
  if p_name = 'wa_app_secret' and btrim(p_value) !~ '^[a-f0-9]{32}$' then raise exception 'La clave secreta de la app de Meta tiene 32 letras y números (a-f, 0-9)'; end if;\r
  if p_name = 'twilio_token' and btrim(p_value) !~ '^[a-f0-9]{32}$' then raise exception 'El Auth Token de Twilio tiene 32 letras y números (a-f, 0-9)'; end if;\r
  if p_name = 'ai_key' and btrim(p_value) !~ '^sk-ant-[A-Za-z0-9_-]{20,}$' then raise exception 'La clave de Claude empieza por sk-ant-'; end if;\r
  insert into public.shop_secrets (shop_id, name, value) values (p_shop, p_name, btrim(p_value))\r
    on conflict (shop_id, name) do update set value = excluded.value, updated_at = now();\r
  return true;\r
end $$;\r
\r
-- ---------- Permisos ----------\r
revoke execute on function public.nexo_qr_set(uuid, uuid, text), public.nexo_touch(), public.nexo_wake(), public.nx_new_code() from public, anon, authenticated;\r
revoke execute on function public.nexo_qr_new(text), public.nexo_qr_poll(uuid, text), public.nexo_qr_info(uuid), public.nexo_my_shops(), public.nexo_shop_by_code(text),\r
  public.nexo_team(uuid), public.nexo_invite_create(uuid, text, text), public.nexo_invite_info(text), public.nexo_invite_accept(text), public.nexo_invite_revoke(uuid, uuid),\r
  public.nexo_member_remove(uuid, uuid), public.nexo_me_threads(), public.nexo_me_start(text), public.nexo_me_post(uuid, text, bigint), public.nexo_me_read(uuid),\r
  public.chat_claim(text, uuid, text), public.nx_can_chat(uuid), public.nx_shop_role(uuid), public.nx_my_thread(uuid) from public, anon;\r
grant execute on function public.nexo_qr_new(text), public.nexo_qr_poll(uuid, text), public.nexo_shop_by_code(text), public.nexo_invite_info(text) to anon, authenticated;\r
grant execute on function public.nexo_qr_info(uuid), public.nexo_my_shops(), public.nexo_team(uuid), public.nexo_invite_create(uuid, text, text), public.nexo_invite_accept(text),\r
  public.nexo_invite_revoke(uuid, uuid), public.nexo_member_remove(uuid, uuid), public.nexo_me_threads(), public.nexo_me_start(text), public.nexo_me_post(uuid, text, bigint),\r
  public.nexo_me_read(uuid), public.chat_claim(text, uuid, text), public.nx_can_chat(uuid), public.nx_shop_role(uuid), public.nx_my_thread(uuid) to authenticated;\r
do $$ begin\r
  if exists (select 1 from pg_roles where rolname = 'service_role') then\r
    execute 'grant execute on function public.nexo_qr_set(uuid, uuid, text), public.nexo_inbound(uuid, text, text, text, text, text, jsonb), public.nexo_thread_for(uuid, text, text, text) to service_role';\r
    execute 'grant select on public.nexo_internal, public.nexo_push, public.shop_members, public.nexo_profiles, public.chat_quick to service_role';\r
    execute 'grant delete on public.nexo_push to service_role';\r
    execute 'grant select, insert, update on public.chat_threads, public.chat_messages to service_role';\r
  end if;\r
end $$;\r
\r
-- ---------- Solo para la Edge Function (llave de servicio) ----------\r
create or replace function public.nexo_srv_role(p_shop uuid, p_user uuid) returns text\r
language sql stable security definer set search_path = public as $$\r
  select coalesce(case when exists (select 1 from public.shops where id = p_shop and owner_id = p_user) then 'dueño'\r
    else (select role from public.shop_members where shop_id = p_shop and user_id = p_user) end, '') $$;\r
\r
create or replace function public.nexo_srv_internal_ok(p_key text) returns boolean\r
language sql stable security definer set search_path = public as $$\r
  select exists (select 1 from public.nexo_internal where id = 1 and secret = p_key and length(coalesce(p_key, '')) >= 32) $$;\r
\r
-- Hilo para subir un archivo: visitante web (token) o cliente con cuenta (p_user). Frena abusos.\r
create or replace function public.nexo_srv_upload_thread(p_slug text, p_thread uuid, p_token text, p_user uuid) returns jsonb\r
language plpgsql stable security definer set search_path = public as $$\r
declare t public.chat_threads; n int;\r
begin\r
  if p_user is not null then select * into t from public.chat_threads where id = p_thread and customer_id = p_user;\r
  else t := public.nx_chat_thread(p_slug, p_thread, p_token); end if;\r
  if t.id is null then return null; end if;\r
  select count(*) into n from public.chat_messages where thread_id = t.id and dir = 'in' and meta ? 'media' and created_at > now() - interval '10 minutes';\r
  if n >= 10 then raise exception 'Enviaste muchos archivos seguidos. Espera unos minutos.'; end if;\r
  return jsonb_build_object('id', t.id, 'shop_id', t.shop_id, 'channel', t.channel);\r
end $$;\r
\r
-- Todo lo que la función necesita saber cuando entra un mensaje (avisos push e IA).\r
create or replace function public.nexo_srv_event(p_message bigint) returns jsonb\r
language plpgsql stable security definer set search_path = public as $$\r
declare m public.chat_messages; t public.chat_threads; s public.shops; pub jsonb;\r
begin\r
  select * into m from public.chat_messages where id = p_message;\r
  if m.id is null then return null; end if;\r
  select * into t from public.chat_threads where id = m.thread_id;\r
  select * into s from public.shops where id = m.shop_id;\r
  select data into pub from public.shop_public where shop_id = s.id;\r
  return jsonb_build_object(\r
    'message', jsonb_build_object('id', m.id, 'dir', m.dir, 'body', m.body, 'meta', m.meta),\r
    'thread', jsonb_build_object('id', t.id, 'channel', t.channel, 'address', t.address, 'name', t.name, 'assignee', t.assignee, 'last_in_at', t.last_in_at),\r
    'customer_id', t.customer_id,\r
    'shop', jsonb_build_object('id', s.id, 'slug', s.slug, 'name', s.name),\r
    'staff', (select coalesce(jsonb_agg(u), '[]') from (select s.owner_id u union select user_id from public.shop_members where shop_id = s.id) x),\r
    'human_recent', exists (select 1 from public.chat_messages where thread_id = t.id and dir = 'out' and not coalesce((meta->>'auto')::boolean, false) and created_at > now() - interval '30 minutes'),\r
    'answered', exists (select 1 from public.chat_messages where thread_id = t.id and id > m.id and dir in ('out', 'bot')),\r
    'ai_today', (select count(*) from public.chat_messages where thread_id = t.id and meta ? 'ai' and created_at > now() - interval '1 day'),\r
    'ai_shop_today', (select count(*) from public.chat_messages where shop_id = s.id and meta ? 'ai' and created_at > now() - interval '1 day'),\r
    -- Las respuestas que calculó el navegador del visitante NO cuentan como de la tienda (no son confiables).\r
    'history', (select coalesce(jsonb_agg(jsonb_build_object('dir', h.dir, 'body', h.body) order by h.id), '[]') from (select id, dir, body from public.chat_messages where thread_id = t.id and dir <> 'note' and not (dir = 'bot' and coalesce((meta->>'browser')::boolean, false)) and id <= m.id order by id desc limit 14) h),\r
    'store', jsonb_build_object('name', coalesce(pub->'settings'->>'storeName', s.name), 'url', coalesce(pub->'settings'->>'storeUrl', ''),\r
      'currency', coalesce(pub->'settings'->>'currency', 'COP'),\r
      'products', (select coalesce(jsonb_agg(jsonb_build_object('t', p->>'title', 'p', p->>'price', 's', p->>'slug', 'q', p->>'stock', 'd', left(regexp_replace(coalesce(p->>'description', ''), '<[^>]+>', ' ', 'g'), 160))), '[]')\r
        from (select p from jsonb_array_elements(coalesce(pub->'products', '[]')) p where coalesce(p->>'status', 'active') in ('active', 'activo') limit 80) x)));\r
end $$;\r
\r
create or replace function public.nexo_srv_subs(p_users uuid[]) returns jsonb\r
language sql stable security definer set search_path = public as $$\r
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'endpoint', endpoint, 'p256dh', p256dh, 'auth', auth)), '[]') from public.nexo_push where user_id = any(p_users) $$;\r
create or replace function public.nexo_srv_unsub(p_id bigint) returns boolean\r
language sql volatile security definer set search_path = public as $$ delete from public.nexo_push where id = p_id returning true $$;\r
\r
create or replace function public.nexo_srv_set_media(p_message bigint, p_media jsonb) returns boolean\r
language sql volatile security definer set search_path = public as $$\r
  update public.chat_messages set meta = meta || jsonb_build_object('media', p_media) where id = p_message returning true $$;\r
\r
-- Envía y guarda un mensaje de la tienda (quién lo envió, respuesta citada y archivo).\r
create or replace function public.nexo_srv_out(p_shop uuid, p_thread uuid, p_dir text, p_body text, p_ext text, p_status text, p_meta jsonb, p_sender uuid, p_reply bigint) returns jsonb\r
language plpgsql volatile security definer set search_path = public as $$\r
declare r public.chat_messages;\r
begin\r
  if p_dir not in ('out', 'bot') then raise exception 'dir'; end if;\r
  insert into public.chat_messages (shop_id, thread_id, dir, body, ext_id, status, meta, sender, reply_to)\r
    values (p_shop, p_thread, p_dir, left(coalesce(nullif(btrim(p_body), ''), '📎 Archivo'), 4096), nullif(p_ext, ''), coalesce(p_status, 'ok'), coalesce(p_meta, '{}'), p_sender,\r
      (select id from public.chat_messages where id = p_reply and thread_id = p_thread))\r
    returning * into r;\r
  return to_jsonb(r);\r
end $$;\r
\r
-- La IA pidió un asesor: el chat queda «pendiente» y con la etiqueta «asesor».\r
create or replace function public.nexo_srv_handoff(p_thread uuid) returns boolean\r
language sql volatile security definer set search_path = public as $$\r
  update public.chat_threads set status = 'pendiente', tags = case when 'asesor' = any(tags) or cardinality(tags) >= 12 then tags else tags || '{asesor}'::text[] end\r
  where id = p_thread returning true $$;\r
\r
create or replace function public.nexo_srv_in_media(p_thread uuid, p_body text, p_media jsonb, p_user uuid) returns bigint\r
language plpgsql volatile security definer set search_path = public as $$\r
declare t public.chat_threads; mid bigint;\r
begin\r
  select * into t from public.chat_threads where id = p_thread;\r
  insert into public.chat_messages (shop_id, thread_id, dir, body, meta, sender) values (t.shop_id, t.id, 'in', left(coalesce(nullif(btrim(p_body), ''), '📎 Archivo'), 2000), jsonb_build_object('media', p_media), p_user)\r
    returning id into mid;\r
  return mid;\r
end $$;\r
\r
revoke execute on function public.nexo_srv_role(uuid, uuid), public.nexo_srv_internal_ok(text), public.nexo_srv_upload_thread(text, uuid, text, uuid), public.nexo_srv_event(bigint),\r
  public.nexo_srv_subs(uuid[]), public.nexo_srv_unsub(bigint), public.nexo_srv_set_media(bigint, jsonb), public.nexo_srv_out(uuid, uuid, text, text, text, text, jsonb, uuid, bigint),\r
  public.nexo_srv_in_media(uuid, text, jsonb, uuid), public.nexo_srv_handoff(uuid) from public, anon, authenticated;\r
do $$ begin\r
  if exists (select 1 from pg_roles where rolname = 'service_role') then\r
    execute 'grant execute on function public.nexo_srv_role(uuid, uuid), public.nexo_srv_internal_ok(text), public.nexo_srv_upload_thread(text, uuid, text, uuid), public.nexo_srv_event(bigint),\r
      public.nexo_srv_subs(uuid[]), public.nexo_srv_unsub(bigint), public.nexo_srv_set_media(bigint, jsonb), public.nexo_srv_out(uuid, uuid, text, text, text, text, jsonb, uuid, bigint),\r
      public.nexo_srv_in_media(uuid, text, jsonb, uuid), public.nexo_srv_handoff(uuid) to service_role';\r
  end if;\r
end $$;\r
\r
-- Funciones de disparador: nadie las llama por la API.\r
revoke execute on function public.nexo_assignee_check(), public.nx_code_lock() from public, anon, authenticated;\r
alter function public.nx_try_uuid(text) set search_path = public;\r
\r
-- Claves de avisos push (VAPID): las genera la Edge Function una vez y las guarda aquí (solo la llave de servicio).\r
alter table public.nexo_internal add column if not exists vapid_public text;\r
alter table public.nexo_internal add column if not exists vapid_private text;\r
create or replace function public.nexo_srv_vapid() returns jsonb\r
language sql stable security definer set search_path = public as $$\r
  select jsonb_build_object('publicKey', vapid_public, 'privateKey', vapid_private) from public.nexo_internal where id = 1 $$;\r
create or replace function public.nexo_srv_vapid_set(p_public text, p_private text) returns jsonb\r
language plpgsql volatile security definer set search_path = public as $$\r
begin\r
  if p_public !~ '^[A-Za-z0-9_-]{80,90}$' or p_private !~ '^[A-Za-z0-9_-]{40,45}$' then raise exception 'claves'; end if;\r
  update public.nexo_internal set vapid_public = p_public, vapid_private = p_private where id = 1 and vapid_public is null;\r
  return public.nexo_srv_vapid();\r
end $$;\r
revoke execute on function public.nexo_srv_vapid(), public.nexo_srv_vapid_set(text, text) from public, anon, authenticated;\r
do $$ begin\r
  if exists (select 1 from pg_roles where rolname = 'service_role') then\r
    execute 'grant execute on function public.nexo_srv_vapid(), public.nexo_srv_vapid_set(text, text) to service_role';\r
  end if;\r
end $$;\r
\r
-- La base avisa a la Edge Function (avisos push e IA). Cambia el proyecto si usas otro.\r
-- La URL de las funciones NO va aquí: cada instalación pone la suya (en Nexlora ya está guardada).\r
-- Mientras falte, nexo_wake no llama a nadie. Para activarlo:\r
--   insert into public.nexo_settings (key, value) values ('functions_url', 'https://<proyecto>.supabase.co/functions/v1');\r
\r
-- Nexo: niveles del equipo (23/12/2026). Requiere Nexo v2.\r
-- dueño (5) > admin (4) > supervisor (3) > agente (2) > lector (1).\r
--   lector:     ve los chats y las tareas; no escribe nada.\r
--   agente:     responde, asigna, crea y cierra tareas; borra solo las tareas que él creó.\r
--   supervisor: además, difusiones, respuestas rápidas y borrar cualquier tarea.\r
--   admin:      además, invitar, quitar y cambiar niveles (sin tocar a otros admin).\r
-- (Borrar chats y mensajes no lo puede hacer nadie del equipo: no tiene permiso de columnas desde v2.)\r
--   dueño:      todo, y es el único que crea administradores.\r
\r
alter table public.shop_members drop constraint if exists shop_members_role_check;\r
alter table public.shop_members add constraint shop_members_role_check check (role in ('admin', 'supervisor', 'agente', 'lector'));\r
alter table public.shop_invites drop constraint if exists shop_invites_role_check;\r
alter table public.shop_invites add constraint shop_invites_role_check check (role in ('admin', 'supervisor', 'agente', 'lector'));\r
\r
create or replace function public.nx_role_rank(p_role text) returns int\r
language sql immutable set search_path = public as $$\r
  select case p_role when 'dueño' then 5 when 'admin' then 4 when 'supervisor' then 3 when 'agente' then 2 when 'lector' then 1 else 0 end $$;\r
\r
-- Nivel de quien llama en la tienda (0 si no es del equipo).\r
create or replace function public.nx_shop_rank(p_shop uuid) returns int\r
language sql stable security definer set search_path = public as $$ select public.nx_role_rank(public.nx_shop_role(p_shop)) $$;\r
\r
-- Chats\r
drop policy if exists chat_threads_owner on public.chat_threads;\r
drop policy if exists chat_threads_team_read on public.chat_threads;\r
drop policy if exists chat_threads_team_edit on public.chat_threads;\r
create policy chat_threads_team_read on public.chat_threads for select to authenticated using (public.nx_shop_rank(shop_id) >= 1);\r
create policy chat_threads_team_edit on public.chat_threads for update to authenticated using (public.nx_shop_rank(shop_id) >= 2) with check (public.nx_shop_rank(shop_id) >= 2);\r
\r
-- Mensajes\r
drop policy if exists chat_messages_owner on public.chat_messages;\r
drop policy if exists chat_messages_team_read on public.chat_messages;\r
drop policy if exists chat_messages_team_write on public.chat_messages;\r
drop policy if exists chat_messages_team_edit on public.chat_messages;\r
create policy chat_messages_team_read on public.chat_messages for select to authenticated using (public.nx_shop_rank(shop_id) >= 1);\r
create policy chat_messages_team_write on public.chat_messages for insert to authenticated\r
  with check (public.nx_shop_rank(shop_id) >= 2 and dir in ('out', 'note') and exists (select 1 from public.chat_threads t where t.id = thread_id and t.shop_id = chat_messages.shop_id));\r
create policy chat_messages_team_edit on public.chat_messages for update to authenticated using (public.nx_shop_rank(shop_id) >= 2) with check (public.nx_shop_rank(shop_id) >= 2);\r
\r
-- Tareas\r
drop policy if exists chat_tasks_team on public.chat_tasks;\r
drop policy if exists chat_tasks_team_read on public.chat_tasks;\r
drop policy if exists chat_tasks_team_write on public.chat_tasks;\r
drop policy if exists chat_tasks_team_edit on public.chat_tasks;\r
drop policy if exists chat_tasks_team_delete on public.chat_tasks;\r
create policy chat_tasks_team_read on public.chat_tasks for select to authenticated using (public.nx_shop_rank(shop_id) >= 1);\r
create policy chat_tasks_team_write on public.chat_tasks for insert to authenticated\r
  with check (public.nx_shop_rank(shop_id) >= 2 and (thread_id is null or exists (select 1 from public.chat_threads t where t.id = thread_id and t.shop_id = chat_tasks.shop_id)));\r
create policy chat_tasks_team_edit on public.chat_tasks for update to authenticated using (public.nx_shop_rank(shop_id) >= 2)\r
  with check (public.nx_shop_rank(shop_id) >= 2 and (thread_id is null or exists (select 1 from public.chat_threads t where t.id = thread_id and t.shop_id = chat_tasks.shop_id)));\r
create policy chat_tasks_team_delete on public.chat_tasks for delete to authenticated\r
  using (public.nx_shop_rank(shop_id) >= 3 or (public.nx_shop_rank(shop_id) >= 2 and created_by = auth.uid()));\r
\r
-- Respuestas rápidas: todos las usan; las crean y borran supervisor en adelante.\r
drop policy if exists chat_quick_team on public.chat_quick;\r
drop policy if exists chat_quick_team_read on public.chat_quick;\r
drop policy if exists chat_quick_team_manage on public.chat_quick;\r
create policy chat_quick_team_read on public.chat_quick for select to authenticated using (public.nx_shop_rank(shop_id) >= 1);\r
create policy chat_quick_team_manage on public.chat_quick for all to authenticated using (public.nx_shop_rank(shop_id) >= 3) with check (public.nx_shop_rank(shop_id) >= 3);\r
\r
-- Archivos: el lector solo mira.\r
do $$ begin\r
  if exists (select 1 from pg_namespace where nspname = 'storage') and exists (select 1 from pg_tables where schemaname = 'storage' and tablename = 'objects') then\r
    execute 'drop policy if exists nexo_media_team_insert on storage.objects';\r
    execute $p$create policy nexo_media_team_insert on storage.objects for insert to authenticated\r
      with check (bucket_id = 'nexo-media' and public.nx_shop_rank(public.nx_try_uuid((storage.foldername(name))[1])) >= 2)$p$;\r
  end if;\r
end $$;\r
\r
-- Invitar: admin crea supervisor/agente/lector; solo el dueño crea admin.\r
create or replace function public.nexo_invite_create(p_shop uuid, p_role text, p_name text) returns text\r
language plpgsql volatile security definer set search_path = public as $$\r
declare tok text; n int;\r
begin\r
  if public.nx_shop_rank(p_shop) < 4 then raise exception 'Solo el dueño o un administrador invita al equipo'; end if;\r
  if p_role not in ('admin', 'supervisor', 'agente', 'lector') then raise exception 'Nivel no válido'; end if;\r
  if p_role = 'admin' and public.nx_shop_role(p_shop) <> 'dueño' then raise exception 'Solo el dueño crea administradores'; end if;\r
  select count(*) into n from public.shop_invites where shop_id = p_shop and used_at is null and expires_at > now();\r
  if n >= 30 then raise exception 'Tienes muchas invitaciones abiertas: borra alguna primero'; end if;\r
  select count(*) into n from public.shop_members where shop_id = p_shop;\r
  if n >= 50 then raise exception 'El equipo llegó al máximo de 50 personas'; end if;\r
  tok := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');\r
  insert into public.shop_invites (shop_id, token_hash, role, name) values (p_shop, public.nx_sha(tok), p_role, left(btrim(coalesce(p_name, '')), 60));\r
  return tok;\r
end $$;\r
\r
-- Quitar a alguien: el dueño a cualquiera, un admin a quien esté por debajo; cualquiera puede salirse.\r
create or replace function public.nexo_member_remove(p_shop uuid, p_user uuid) returns boolean\r
language plpgsql volatile security definer set search_path = public as $$\r
declare target text;\r
begin\r
  select role into target from public.shop_members where shop_id = p_shop and user_id = p_user;\r
  if target is null then return false; end if;\r
  if not (p_user = auth.uid() or public.nx_shop_role(p_shop) = 'dueño' or (public.nx_shop_rank(p_shop) = 4 and public.nx_role_rank(target) < 4)) then raise exception 'Sin permiso'; end if;\r
  delete from public.shop_members where shop_id = p_shop and user_id = p_user;\r
  delete from public.shop_invites where shop_id = p_shop and created_by = p_user and used_at is null;\r
  update public.chat_threads set assignee = null where shop_id = p_shop and assignee = p_user;\r
  return true;\r
end $$;\r
\r
-- Cambiar el nivel de alguien del equipo.\r
create or replace function public.nexo_member_role(p_shop uuid, p_user uuid, p_role text) returns boolean\r
language plpgsql volatile security definer set search_path = public as $$\r
declare target text; me text := public.nx_shop_role(p_shop);\r
begin\r
  if p_role not in ('admin', 'supervisor', 'agente', 'lector') then raise exception 'Nivel no válido'; end if;\r
  if p_user = auth.uid() then raise exception 'No puedes cambiar tu propio nivel'; end if;\r
  select role into target from public.shop_members where shop_id = p_shop and user_id = p_user;\r
  if target is null then return false; end if;\r
  if not (me = 'dueño' or (me = 'admin' and public.nx_role_rank(target) < 4 and p_role <> 'admin')) then raise exception 'Sin permiso para cambiar ese nivel'; end if;\r
  update public.shop_members set role = p_role where shop_id = p_shop and user_id = p_user;\r
  if public.nx_role_rank(p_role) < 4 then delete from public.shop_invites where shop_id = p_shop and created_by = p_user and used_at is null; end if;\r
  if p_role = 'lector' then update public.chat_threads set assignee = null where shop_id = p_shop and assignee = p_user; end if;\r
  return true;\r
end $$;\r
\r
-- Asignar chats: solo a quien puede responder (agente en adelante).\r
create or replace function public.nexo_assignee_check() returns trigger\r
language plpgsql security definer set search_path = public as $$\r
begin\r
  if new.assignee is not null and new.assignee is distinct from old.assignee then\r
    if not (exists (select 1 from public.shops where id = new.shop_id and owner_id = new.assignee)\r
         or exists (select 1 from public.shop_members where shop_id = new.shop_id and user_id = new.assignee and role <> 'lector')) then\r
      raise exception 'Solo puedes asignar el chat a alguien del equipo que pueda responder';\r
    end if;\r
  end if;\r
  return new;\r
end $$;\r
\r
revoke execute on function public.nx_shop_rank(uuid), public.nexo_member_role(uuid, uuid, text) from public, anon;\r
grant execute on function public.nx_shop_rank(uuid), public.nexo_member_role(uuid, uuid, text) to authenticated;\r
revoke execute on function public.nexo_assignee_check() from public, anon, authenticated;\r
\r
\r
-- =====================================================================================\r
-- Nexlora Business · contactos únicos, embudo de ventas, notas, publicaciones y estadísticas\r
-- Se puede correr varias veces. Deshacer: 2026-12-23-business-deshacer.sql\r
--\r
-- · biz_contacts: una persona, aunque escriba por varios canales. Solo se une sola por datos que\r
--   el canal VERIFICA (número de WhatsApp, cuenta de Nexo, id de Instagram/Messenger). Lo que la\r
--   persona «dice ser» (chat web, SMS, correo) queda en \`claimed\` y nunca une contactos solo.\r
-- · biz_contact_threads: qué chats son de cada contacto.\r
-- · biz_deals: oportunidades del embudo. biz_notes: notas internas del contacto.\r
-- · biz_posts: calendario de publicaciones. biz_settings: etapas, plan y redes (sin claves).\r
-- · Niveles: lector 1 ve; asesor 2 edita contactos, notas y oportunidades; supervisor 3 publica,\r
--   une contactos y ve estadísticas; admin 4 cambia ajustes y borra contactos.\r
-- =====================================================================================\r
\r
create table if not exists public.biz_contacts (\r
  id uuid primary key default gen_random_uuid(),\r
  shop_id uuid not null references public.shops(id) on delete cascade,\r
  name text not null default '' check (length(name) <= 80),\r
  phones text[] not null default '{}',          -- confirmados (canal verificado o escritos por el equipo)\r
  emails text[] not null default '{}',\r
  keys text[] not null default '{}',            -- identidades para unir chats: tel:573001234567, mail:x@y.co, uid:…, ig:…, fb:…, ns:…\r
  verified text[] not null default '{}',        -- solo el servidor: celulares/correos que el canal verificó o el equipo confirmó (tel:…, mail:…)\r
  claimed jsonb not null default '{}',          -- lo que la persona dijo y nadie verificó: {phones:[], emails:[]}\r
  tags text[] not null default '{}',\r
  stage text not null default 'nuevo' check (length(stage) between 1 and 40),\r
  owner uuid references auth.users(id) on delete set null,\r
  source text not null default '' check (length(source) <= 40),\r
  city text not null default '' check (length(city) <= 60),\r
  merged_into uuid references public.biz_contacts(id) on delete set null,\r
  last_at timestamptz not null default now(),\r
  created_at timestamptz not null default now(),\r
  updated_at timestamptz not null default now()\r
);\r
create index if not exists biz_contacts_shop on public.biz_contacts (shop_id, last_at desc);\r
create index if not exists biz_contacts_keys on public.biz_contacts using gin (keys);\r
\r
create table if not exists public.biz_contact_threads (\r
  thread_id uuid primary key references public.chat_threads(id) on delete cascade,\r
  contact_id uuid not null references public.biz_contacts(id) on delete cascade,\r
  shop_id uuid not null references public.shops(id) on delete cascade\r
);\r
create index if not exists biz_contact_threads_contact on public.biz_contact_threads (contact_id);\r
\r
create table if not exists public.biz_deals (\r
  id uuid primary key default gen_random_uuid(),\r
  shop_id uuid not null references public.shops(id) on delete cascade,\r
  contact_id uuid references public.biz_contacts(id) on delete cascade,\r
  title text not null check (length(title) between 1 and 120),\r
  value numeric not null default 0 check (value >= 0 and value < 1e12),\r
  stage text not null default 'nuevo' check (length(stage) between 1 and 40),\r
  owner uuid references auth.users(id) on delete set null,\r
  close_on date,\r
  pos double precision not null default 0,\r
  won_at timestamptz,\r
  created_by uuid default auth.uid() references auth.users(id) on delete set null,\r
  created_at timestamptz not null default now(),\r
  updated_at timestamptz not null default now()\r
);\r
create index if not exists biz_deals_shop on public.biz_deals (shop_id, stage, pos);\r
\r
create table if not exists public.biz_notes (\r
  id uuid primary key default gen_random_uuid(),\r
  shop_id uuid not null references public.shops(id) on delete cascade,\r
  contact_id uuid not null references public.biz_contacts(id) on delete cascade,\r
  body text not null check (length(body) between 1 and 4000),\r
  by_user uuid default auth.uid() references auth.users(id) on delete set null,\r
  by_name text not null default '' check (length(by_name) <= 60),\r
  created_at timestamptz not null default now()\r
);\r
create index if not exists biz_notes_contact on public.biz_notes (contact_id, created_at desc);\r
\r
create table if not exists public.biz_posts (\r
  id uuid primary key default gen_random_uuid(),\r
  shop_id uuid not null references public.shops(id) on delete cascade,\r
  body text not null default '' check (length(body) <= 5000),\r
  media jsonb not null default '[]',            -- [{url, mime}] fotos públicas\r
  networks text[] not null default '{nexsocial}' check (networks <@ array['nexsocial', 'instagram', 'facebook']::text[]),\r
  scheduled_at timestamptz,\r
  status text not null default 'borrador' check (status in ('borrador', 'programada', 'publicando', 'publicada', 'fallida')),\r
  results jsonb not null default '{}',          -- por red: {id, url, error, at, likes, comments, reach}\r
  tries int not null default 0,\r
  created_by uuid default auth.uid() references auth.users(id) on delete set null,\r
  created_at timestamptz not null default now(),\r
  updated_at timestamptz not null default now(),\r
  check (status = 'borrador' or scheduled_at is not null),\r
  check (status = 'borrador' or length(btrim(body)) > 0 or jsonb_array_length(media) > 0)\r
);\r
create index if not exists biz_posts_due on public.biz_posts (status, scheduled_at);\r
create index if not exists biz_posts_shop on public.biz_posts (shop_id, scheduled_at);\r
\r
create table if not exists public.biz_settings (\r
  shop_id uuid primary key references public.shops(id) on delete cascade,\r
  stages jsonb not null default '[{"id":"nuevo","name":"Nuevo"},{"id":"interesado","name":"Interesado"},{"id":"cotizado","name":"Cotizado"},{"id":"ganado","name":"Ganado","won":true},{"id":"perdido","name":"Perdido","lost":true}]',\r
  social jsonb not null default '{}',           -- datos públicos de las redes conectadas (nunca claves)\r
  goals jsonb not null default '{}',            -- metas: {ventasMes, respuestaMin}\r
  updated_at timestamptz not null default now(),\r
  check (jsonb_typeof(stages) = 'array' and jsonb_array_length(stages) between 2 and 12)\r
);\r
\r
-- ---------- Identidades ----------\r
-- Celular en formato internacional con «+». Si ya trae «+» o «00» (WhatsApp, números de otro país), se deja tal cual;\r
-- solo un celular colombiano escrito a mano (10 dígitos que empiezan por 3) recibe el +57. Así +57 300… y +354 6…\r
-- nunca se confunden, y normalizar dos veces da lo mismo.\r
create or replace function public.biz_norm_phone(t text) returns text language sql immutable as $$\r
  select case when intl and length(d) between 8 and 15 then '+' || d\r
              when not intl and d ~ '^3\\d{9}$' then '+57' || d\r
              when not intl and d ~ '^57\\d{10}$' then '+' || d\r
              else null end\r
  from (select btrim(coalesce(t, '')) ~ '^(\\+|00)' intl, regexp_replace(regexp_replace(btrim(coalesce(t, '')), '^00', ''), '\\D', '', 'g') d) q $$;\r
-- Últimos 10 dígitos: solo para sugerir posibles duplicados, nunca para unir solos.\r
create or replace function public.biz_tail(t text) returns text language sql immutable as $$ select right(regexp_replace(coalesce(t, ''), '\\D', '', 'g'), 10) $$;\r
create or replace function public.biz_norm_email(t text) returns text language sql immutable as $$\r
  select case when lower(btrim(coalesce(t, ''))) ~ '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$' then lower(btrim(t)) else null end $$;\r
\r
-- Al guardar un contacto: limpia celulares y correos y recalcula sus identidades tel:/mail:.\r
create or replace function public.biz_contact_keys() returns trigger\r
language plpgsql set search_path = public as $$\r
begin\r
  new.phones := coalesce((select array_agg(distinct p) from (select public.biz_norm_phone(x) p from unnest(new.phones) x) q where p is not null), '{}');\r
  new.emails := coalesce((select array_agg(distinct e) from (select public.biz_norm_email(x) e from unnest(new.emails) x) q where e is not null), '{}');\r
  new.tags := coalesce((select array_agg(distinct t) from (select left(lower(btrim(x)), 30) t from unnest(new.tags) x) q where t <> ''), '{}');\r
  if array_length(new.phones, 1) > 10 or array_length(new.emails, 1) > 10 or array_length(new.tags, 1) > 30 then raise exception 'Demasiados datos en un contacto'; end if;\r
  -- Lo verificado solo vale mientras el dato siga en el contacto.\r
  new.verified := coalesce((select array_agg(distinct v) from unnest(new.verified) v where ('tel:' || public.biz_norm_phone(substr(v, 5))) = v and substr(v, 5) = any(new.phones)\r
    or (v like 'mail:%' and substr(v, 6) = any(new.emails))), '{}');\r
  new.keys := coalesce((select array_agg(distinct k) from (\r
      select k from unnest(new.keys) k where k !~ '^(tel|mail):'\r
      union all select 'tel:' || p from unnest(new.phones) p\r
      union all select 'mail:' || e from unnest(new.emails) e) q), '{}');\r
  new.updated_at := now();\r
  return new;\r
end $$;\r
drop trigger if exists biz_contact_keys on public.biz_contacts;\r
create trigger biz_contact_keys before insert or update on public.biz_contacts for each row execute function public.biz_contact_keys();\r
\r
-- Identidades verificadas de un chat (solo lo que el canal garantiza).\r
create or replace function public.biz_thread_keys(t public.chat_threads) returns text[]\r
language plpgsql stable security definer set search_path = public as $$\r
declare k text[] := '{}'; em text;\r
begin\r
  -- WhatsApp entrega el número completo con indicativo (sin «+»): se usa tal cual. Solo cuenta como verificado\r
  -- cuando la persona ya escribió desde ese número (un chat que inició la tienda puede ser a cualquier número).\r
  if t.channel = 'whatsapp' and t.last_in_at is not null and public.biz_norm_phone('+' || t.address) is not null then k := k || ('tel:' || public.biz_norm_phone('+' || t.address)); end if;\r
  if t.channel = 'instagram' and t.address <> '' then k := k || ('ig:' || t.address); end if;\r
  if t.channel = 'messenger' and t.address <> '' then k := k || ('fb:' || t.address); end if;\r
  if t.channel = 'nexsocial' and t.address <> '' then k := k || ('ns:' || t.address); end if;\r
  if t.customer_id is not null then\r
    k := k || ('uid:' || t.customer_id::text);\r
    select public.biz_norm_email(email) into em from auth.users where id = t.customer_id and email_confirmed_at is not null; -- correo confirmado por la cuenta\r
    if em is not null then k := k || ('mail:' || em); end if;\r
  end if;\r
  return k;\r
end $$;\r
\r
-- Une (o crea) el contacto de un chat. Nunca hace fallar a Nexo: si algo sale mal, solo no se une.\r
create or replace function public.biz_link_thread(t public.chat_threads) returns uuid\r
language plpgsql volatile security definer set search_path = public as $$\r
declare cid uuid; k text[]; ph text; em text; nm text; cl jsonb;\r
begin\r
  k := public.biz_thread_keys(t);\r
  ph := case when t.channel = 'whatsapp' and t.last_in_at is not null then public.biz_norm_phone('+' || t.address) end;\r
  select public.biz_norm_email(email) into em from auth.users where id = t.customer_id and email_confirmed_at is not null;\r
  select contact_id into cid from public.biz_contact_threads where thread_id = t.id;\r
  if cid is not null then\r
    -- Puede llegar una identidad nueva (p. ej. el cliente inició sesión): se suma, sin unir con otros.\r
    update public.biz_contacts set keys = (select coalesce(array_agg(distinct x), '{}') from unnest(keys || k) x),\r
      phones = case when ph is null or ph = any(phones) then phones else phones || ph end,\r
      emails = case when em is null or em = any(emails) then emails else emails || em end,\r
      verified = (select coalesce(array_agg(distinct x), '{}') from unnest(verified || array(select x from unnest(k) x where x ~ '^(tel|mail):')) x),\r
      last_at = greatest(last_at, t.last_at), name = case when name = '' then left(t.name, 80) else name end\r
      where id = cid and (not keys @> k or not verified @> array(select x from unnest(k) x where x ~ '^(tel|mail):') or last_at < t.last_at or name = '');\r
    return cid;\r
  end if;\r
  if array_length(k, 1) > 0 then\r
    select id into cid from public.biz_contacts where shop_id = t.shop_id and merged_into is null and keys && k order by created_at limit 1;\r
  end if;\r
  if cid is null then\r
    nm := left(coalesce(nullif(btrim(t.name), ''), nullif(btrim(t.contact->>'name'), ''),\r
      case when t.channel = 'email' then split_part(t.address, '@', 1) when t.channel in ('whatsapp', 'sms') then '+' || t.address else 'Visitante' end), 80);\r
    cl := jsonb_build_object(\r
      'phones', to_jsonb(array_remove(array[case when t.channel = 'sms' or (t.channel = 'whatsapp' and t.last_in_at is null) then public.biz_norm_phone('+' || t.address) end, public.biz_norm_phone(t.contact->>'phone')], null)),\r
      'emails', to_jsonb(array_remove(array[case when t.channel = 'email' then public.biz_norm_email(t.address) end, public.biz_norm_email(t.contact->>'email')], null)));\r
    insert into public.biz_contacts (shop_id, name, phones, emails, keys, verified, claimed, source, last_at)\r
      values (t.shop_id, nm, array_remove(array[ph], null), array_remove(array[em], null), k, array(select x from unnest(k) x where x ~ '^(tel|mail):'), cl, t.channel, t.last_at)\r
      returning id into cid;\r
  else\r
    update public.biz_contacts set keys = (select coalesce(array_agg(distinct x), '{}') from unnest(keys || k) x),\r
      phones = case when ph is null or ph = any(phones) then phones else phones || ph end,\r
      emails = case when em is null or em = any(emails) then emails else emails || em end,\r
      verified = (select coalesce(array_agg(distinct x), '{}') from unnest(verified || array(select x from unnest(k) x where x ~ '^(tel|mail):')) x),\r
      last_at = greatest(last_at, t.last_at) where id = cid;\r
  end if;\r
  insert into public.biz_contact_threads (thread_id, contact_id, shop_id) values (t.id, cid, t.shop_id) on conflict (thread_id) do nothing;\r
  return cid;\r
exception when others then\r
  raise warning 'biz_link_thread: %', sqlerrm;\r
  return null;\r
end $$;\r
revoke execute on function public.biz_link_thread(public.chat_threads) from public, anon, authenticated;\r
revoke execute on function public.biz_thread_keys(public.chat_threads) from public, anon, authenticated;\r
\r
create or replace function public.biz_on_thread() returns trigger\r
language plpgsql security definer set search_path = public as $$\r
begin\r
  if tg_op = 'INSERT' or new.customer_id is distinct from old.customer_id or (old.last_in_at is null and new.last_in_at is not null) or new.name is distinct from old.name\r
     or new.contact is distinct from old.contact or new.last_at > old.last_at + interval '1 minute' then\r
    perform public.biz_link_thread(new);\r
  end if;\r
  return new;\r
end $$;\r
drop trigger if exists biz_on_thread on public.chat_threads;\r
create trigger biz_on_thread after insert or update on public.chat_threads for each row execute function public.biz_on_thread();\r
\r
-- ---------- Permisos ----------\r
alter table public.biz_contacts enable row level security;\r
alter table public.biz_contact_threads enable row level security;\r
alter table public.biz_deals enable row level security;\r
alter table public.biz_notes enable row level security;\r
alter table public.biz_posts enable row level security;\r
alter table public.biz_settings enable row level security;\r
revoke all on public.biz_contacts, public.biz_contact_threads, public.biz_deals, public.biz_notes, public.biz_posts, public.biz_settings from anon, authenticated;\r
\r
drop policy if exists biz_contacts_read on public.biz_contacts;\r
drop policy if exists biz_contacts_add on public.biz_contacts;\r
drop policy if exists biz_contacts_edit on public.biz_contacts;\r
drop policy if exists biz_contacts_del on public.biz_contacts;\r
create policy biz_contacts_read on public.biz_contacts for select to authenticated using (public.nx_shop_rank(shop_id) >= 1);\r
create policy biz_contacts_add on public.biz_contacts for insert to authenticated with check (public.nx_shop_rank(shop_id) >= 2 and merged_into is null);\r
create policy biz_contacts_edit on public.biz_contacts for update to authenticated using (public.nx_shop_rank(shop_id) >= 2) with check (public.nx_shop_rank(shop_id) >= 2);\r
create policy biz_contacts_del on public.biz_contacts for delete to authenticated using (public.nx_shop_rank(shop_id) >= 4);\r
-- El equipo edita nombre, datos, etiquetas, etapa y responsable; las identidades y uniones solo las cambia el servidor.\r
grant select, delete on public.biz_contacts to authenticated;\r
grant insert (shop_id, name, phones, emails, tags, stage, owner, source, city) on public.biz_contacts to authenticated;\r
grant update (name, phones, emails, tags, stage, owner, city) on public.biz_contacts to authenticated;\r
\r
drop policy if exists biz_ct_read on public.biz_contact_threads;\r
create policy biz_ct_read on public.biz_contact_threads for select to authenticated using (public.nx_shop_rank(shop_id) >= 1);\r
grant select on public.biz_contact_threads to authenticated;\r
\r
drop policy if exists biz_deals_read on public.biz_deals;\r
drop policy if exists biz_deals_add on public.biz_deals;\r
drop policy if exists biz_deals_edit on public.biz_deals;\r
drop policy if exists biz_deals_del on public.biz_deals;\r
create policy biz_deals_read on public.biz_deals for select to authenticated using (public.nx_shop_rank(shop_id) >= 1);\r
create policy biz_deals_add on public.biz_deals for insert to authenticated with check (public.nx_shop_rank(shop_id) >= 2\r
  and (contact_id is null or exists (select 1 from public.biz_contacts c where c.id = contact_id and c.shop_id = biz_deals.shop_id)));\r
create policy biz_deals_edit on public.biz_deals for update to authenticated using (public.nx_shop_rank(shop_id) >= 2) with check (public.nx_shop_rank(shop_id) >= 2\r
  and (contact_id is null or exists (select 1 from public.biz_contacts c where c.id = contact_id and c.shop_id = biz_deals.shop_id)));\r
create policy biz_deals_del on public.biz_deals for delete to authenticated using (public.nx_shop_rank(shop_id) >= 3 or (public.nx_shop_rank(shop_id) >= 2 and created_by = auth.uid()));\r
grant select, delete on public.biz_deals to authenticated;\r
grant insert (shop_id, contact_id, title, value, stage, owner, close_on, pos) on public.biz_deals to authenticated;\r
grant update (contact_id, title, value, stage, owner, close_on, pos, won_at) on public.biz_deals to authenticated;\r
\r
drop policy if exists biz_notes_read on public.biz_notes;\r
drop policy if exists biz_notes_add on public.biz_notes;\r
drop policy if exists biz_notes_del on public.biz_notes;\r
create policy biz_notes_read on public.biz_notes for select to authenticated using (public.nx_shop_rank(shop_id) >= 1);\r
create policy biz_notes_add on public.biz_notes for insert to authenticated with check (public.nx_shop_rank(shop_id) >= 2 and by_user = auth.uid()\r
  and exists (select 1 from public.biz_contacts c where c.id = contact_id and c.shop_id = biz_notes.shop_id));\r
create policy biz_notes_del on public.biz_notes for delete to authenticated using (public.nx_shop_rank(shop_id) >= 3 or (public.nx_shop_rank(shop_id) >= 2 and by_user = auth.uid()));\r
grant select, delete on public.biz_notes to authenticated;\r
grant insert (shop_id, contact_id, body, by_user) on public.biz_notes to authenticated;\r
-- El autor lo pone el servidor (nadie firma una nota con otro nombre).\r
create or replace function public.biz_note_author() returns trigger\r
language plpgsql security definer set search_path = public as $$\r
begin\r
  if auth.uid() is not null then\r
    new.by_user := auth.uid();\r
    new.by_name := left(coalesce(nullif((select name from public.shop_members where shop_id = new.shop_id and user_id = auth.uid()), ''),\r
      nullif((select name from public.nexo_profiles where user_id = auth.uid()), ''), case when public.nx_shop_role(new.shop_id) = 'dueño' then 'Dueño' else 'Equipo' end), 60);\r
  end if;\r
  return new;\r
end $$;\r
drop trigger if exists biz_note_author on public.biz_notes;\r
create trigger biz_note_author before insert on public.biz_notes for each row execute function public.biz_note_author();\r
\r
drop policy if exists biz_posts_read on public.biz_posts;\r
drop policy if exists biz_posts_add on public.biz_posts;\r
drop policy if exists biz_posts_edit on public.biz_posts;\r
drop policy if exists biz_posts_del on public.biz_posts;\r
create policy biz_posts_read on public.biz_posts for select to authenticated using (public.nx_shop_rank(shop_id) >= 1);\r
create policy biz_posts_add on public.biz_posts for insert to authenticated with check (public.nx_shop_rank(shop_id) >= 3 and status in ('borrador', 'programada'));\r
-- Una publicación ya publicada (o publicándose) no se edita desde el navegador: el resultado lo escribe el servidor.\r
create policy biz_posts_edit on public.biz_posts for update to authenticated using (public.nx_shop_rank(shop_id) >= 3 and status in ('borrador', 'programada', 'fallida'))\r
  with check (public.nx_shop_rank(shop_id) >= 3 and status in ('borrador', 'programada'));\r
create policy biz_posts_del on public.biz_posts for delete to authenticated using (public.nx_shop_rank(shop_id) >= 3 and status <> 'publicando');\r
grant select, delete on public.biz_posts to authenticated;\r
grant insert (shop_id, body, media, networks, scheduled_at, status) on public.biz_posts to authenticated;\r
grant update (body, media, networks, scheduled_at, status) on public.biz_posts to authenticated;\r
\r
drop policy if exists biz_settings_read on public.biz_settings;\r
drop policy if exists biz_settings_add on public.biz_settings;\r
drop policy if exists biz_settings_edit on public.biz_settings;\r
create policy biz_settings_read on public.biz_settings for select to authenticated using (public.nx_shop_rank(shop_id) >= 1);\r
create policy biz_settings_add on public.biz_settings for insert to authenticated with check (public.nx_shop_rank(shop_id) >= 4);\r
create policy biz_settings_edit on public.biz_settings for update to authenticated using (public.nx_shop_rank(shop_id) >= 4) with check (public.nx_shop_rank(shop_id) >= 4);\r
grant select on public.biz_settings to authenticated;\r
grant insert (shop_id, stages, goals) on public.biz_settings to authenticated;\r
grant update (stages, goals, updated_at) on public.biz_settings to authenticated;\r
\r
-- Al ganar una oportunidad se anota la fecha (para las estadísticas); al salir de «ganado» se quita.\r
create or replace function public.biz_deal_touch() returns trigger\r
language plpgsql security definer set search_path = public as $$\r
declare won boolean;\r
begin\r
  select coalesce((select (x->>'won')::boolean from public.biz_settings s, jsonb_array_elements(s.stages) x where s.shop_id = new.shop_id and x->>'id' = new.stage), new.stage = 'ganado') into won;\r
  new.won_at := case when coalesce(won, false) then coalesce(case when tg_op = 'UPDATE' then old.won_at end, now()) else null end;\r
  new.updated_at := now();\r
  return new;\r
end $$;\r
drop trigger if exists biz_deal_touch on public.biz_deals;\r
create trigger biz_deal_touch before insert or update on public.biz_deals for each row execute function public.biz_deal_touch();\r
\r
create or replace function public.biz_post_touch() returns trigger\r
language plpgsql set search_path = public as $$\r
begin\r
  new.updated_at := now();\r
  if tg_op = 'UPDATE' and new.status = 'programada' and old.status = 'fallida' then new.tries := 0; new.results := '{}'; end if;\r
  return new;\r
end $$;\r
drop trigger if exists biz_post_touch on public.biz_posts;\r
create trigger biz_post_touch before insert or update on public.biz_posts for each row execute function public.biz_post_touch();\r
\r
-- ---------- Funciones para la app ----------\r
-- Pedidos de la tienda de un contacto (solo por celulares y correos confirmados).\r
create or replace function public.biz_contact_orders(p_contact uuid) returns jsonb\r
language plpgsql stable security definer set search_path = public as $$\r
declare c public.biz_contacts;\r
begin\r
  select * into c from public.biz_contacts where id = p_contact;\r
  if c.id is null or public.nx_shop_rank(c.shop_id) < 2 then raise exception 'Sin permiso'; end if;\r
  -- Un asesor ve pedidos solo por datos verificados (del canal o confirmados); un supervisor o más, también por lo que el equipo escribió.\r
  if public.nx_shop_rank(c.shop_id) < 3 then\r
    c.phones := array(select substr(v, 5) from unnest(c.verified) v where v like 'tel:%');\r
    c.emails := array(select substr(v, 6) from unnest(c.verified) v where v like 'mail:%');\r
  end if;\r
  return coalesce((select jsonb_agg(o order by o->>'createdAt' desc) from (\r
    select jsonb_build_object('id', r.id, 'number', r.data->'number', 'total', r.data->'total', 'payment', r.data->>'payment', 'fulfillment', r.data->>'fulfillment',\r
      'createdAt', r.data->>'createdAt', 'items', (select coalesce(sum((i->>'qty')::int), 0) from jsonb_array_elements(coalesce(r.data->'items', '[]')) i),\r
      'title', (select string_agg(i->>'title', ', ') from (select i from jsonb_array_elements(coalesce(r.data->'items', '[]')) i limit 3) q)) o\r
    from public.records r\r
    where r.shop_id = c.shop_id and r.kind = 'orders'\r
      and ((public.biz_norm_phone(r.data->'customer'->>'phone') is not null and public.biz_norm_phone(r.data->'customer'->>'phone') = any(c.phones))\r
        or (public.biz_norm_email(r.data->'customer'->>'email') is not null and public.biz_norm_email(r.data->'customer'->>'email') = any(c.emails)))\r
    order by r.created_at desc limit 50) q), '[]');\r
end $$;\r
\r
-- Posibles duplicados: mismo celular o correo (confirmado o dicho) o mismo nombre.\r
create or replace function public.biz_duplicates(p_contact uuid) returns jsonb\r
language plpgsql stable security definer set search_path = public as $$\r
declare c public.biz_contacts; ph text[]; em text[];\r
begin\r
  select * into c from public.biz_contacts where id = p_contact;\r
  if c.id is null or public.nx_shop_rank(c.shop_id) < 2 then raise exception 'Sin permiso'; end if;\r
  ph := array(select public.biz_tail(x) from unnest(c.phones || coalesce(array(select jsonb_array_elements_text(c.claimed->'phones')), '{}')) x);\r
  em := c.emails || coalesce(array(select jsonb_array_elements_text(c.claimed->'emails')), '{}');\r
  return coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'source', o.source, 'phones', o.phones, 'emails', o.emails,\r
      'why', case when array(select public.biz_tail(x) from unnest(o.phones || coalesce(array(select jsonb_array_elements_text(o.claimed->'phones')), '{}')) x) && ph then 'mismo celular'\r
                  when o.emails && em or coalesce(array(select jsonb_array_elements_text(o.claimed->'emails')), '{}') && em then 'mismo correo' else 'mismo nombre' end))\r
    from (select * from public.biz_contacts o where o.shop_id = c.shop_id and o.id <> c.id and o.merged_into is null and (\r
      array(select public.biz_tail(x) from unnest(o.phones || coalesce(array(select jsonb_array_elements_text(o.claimed->'phones')), '{}')) x) && ph or o.emails && em\r
      or coalesce(array(select jsonb_array_elements_text(o.claimed->'emails')), '{}') && em\r
      or (length(btrim(c.name)) >= 4 and lower(btrim(o.name)) = lower(btrim(c.name)) and c.name !~* '^(visitante|\\+)')) limit 5) o), '[]');\r
end $$;\r
\r
-- Unir dos contactos (supervisor o más): todo pasa al que se queda; el otro queda marcado como unido.\r
create or replace function public.biz_merge(p_keep uuid, p_drop uuid) returns uuid\r
language plpgsql volatile security definer set search_path = public as $$\r
declare a public.biz_contacts; b public.biz_contacts;\r
begin\r
  select * into a from public.biz_contacts where id = p_keep for update;\r
  select * into b from public.biz_contacts where id = p_drop for update;\r
  if a.id is null or b.id is null or a.id = b.id or a.shop_id <> b.shop_id then raise exception 'Contactos no válidos'; end if;\r
  if public.nx_shop_rank(a.shop_id) < 3 then raise exception 'Solo un supervisor, administrador o el dueño puede unir contactos'; end if;\r
  if a.merged_into is not null or b.merged_into is not null then raise exception 'Uno de los contactos ya estaba unido a otro'; end if;\r
  update public.biz_contact_threads set contact_id = a.id where contact_id = b.id;\r
  update public.biz_deals set contact_id = a.id where contact_id = b.id;\r
  update public.biz_notes set contact_id = a.id where contact_id = b.id;\r
  update public.biz_contacts set\r
    name = case when a.name = '' or a.name ~* '^(visitante|\\+)' then coalesce(nullif(b.name, ''), a.name) else a.name end,\r
    phones = (select coalesce(array_agg(distinct x), '{}') from unnest(a.phones || b.phones) x),\r
    emails = (select coalesce(array_agg(distinct x), '{}') from unnest(a.emails || b.emails) x),\r
    keys = (select coalesce(array_agg(distinct x), '{}') from unnest(a.keys || b.keys) x),\r
    verified = (select coalesce(array_agg(distinct x), '{}') from unnest(a.verified || b.verified) x),\r
    tags = (select coalesce(array_agg(distinct x), '{}') from unnest(a.tags || b.tags) x),\r
    claimed = jsonb_build_object(\r
      'phones', (select coalesce(jsonb_agg(distinct x), '[]') from (select jsonb_array_elements_text(coalesce(a.claimed->'phones', '[]') || coalesce(b.claimed->'phones', '[]')) x) q),\r
      'emails', (select coalesce(jsonb_agg(distinct x), '[]') from (select jsonb_array_elements_text(coalesce(a.claimed->'emails', '[]') || coalesce(b.claimed->'emails', '[]')) x) q)),\r
    owner = coalesce(a.owner, b.owner), city = case when a.city = '' then b.city else a.city end,\r
    last_at = greatest(a.last_at, b.last_at), created_at = least(a.created_at, b.created_at)\r
  where id = a.id;\r
  update public.biz_contacts set merged_into = a.id, keys = '{}', verified = '{}', phones = '{}', emails = '{}' where id = b.id;\r
  return a.id;\r
end $$;\r
\r
-- Pasar un dato que la persona «dijo» a confirmado (supervisor o más), p. ej. después de llamarla.\r
create or replace function public.biz_confirm(p_contact uuid, p_kind text, p_value text) returns boolean\r
language plpgsql volatile security definer set search_path = public as $$\r
declare c public.biz_contacts; v text;\r
begin\r
  select * into c from public.biz_contacts where id = p_contact for update;\r
  -- Confirmar da acceso a los pedidos de ese dato: solo supervisor o más (después de comprobarlo, p. ej. llamando).\r
  if c.id is null or public.nx_shop_rank(c.shop_id) < 3 then raise exception 'Solo un supervisor, administrador o el dueño confirma datos'; end if;\r
  if p_kind = 'phone' then v := public.biz_norm_phone(p_value);\r
    if v is null or not (c.claimed->'phones') ? v then raise exception 'Ese celular no está por confirmar'; end if;\r
    update public.biz_contacts set phones = phones || v, verified = verified || ('tel:' || v), claimed = jsonb_set(claimed, '{phones}', (claimed->'phones') - v) where id = c.id;\r
  elsif p_kind = 'email' then v := public.biz_norm_email(p_value);\r
    if v is null or not (c.claimed->'emails') ? v then raise exception 'Ese correo no está por confirmar'; end if;\r
    update public.biz_contacts set emails = emails || v, verified = verified || ('mail:' || v), claimed = jsonb_set(claimed, '{emails}', (claimed->'emails') - v) where id = c.id;\r
  else raise exception 'Tipo no válido'; end if;\r
  return true;\r
end $$;\r
\r
-- Traer clientes del CRM del panel (solo el dueño). Lo que dijeron en la tienda entra como «dice ser» (claimed):\r
-- no une chats ni muestra pedidos hasta que un supervisor lo confirme.\r
create or replace function public.biz_import(p_shop uuid, p_rows jsonb) returns int\r
language plpgsql volatile security definer set search_path = public as $$\r
declare r jsonb; n int := 0; ph text; em text;\r
begin\r
  if public.nx_shop_rank(p_shop) < 5 then raise exception 'Solo el dueño trae clientes del panel'; end if;\r
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 5000 then raise exception 'Lista no válida (máximo 5000)'; end if;\r
  for r in select * from jsonb_array_elements(p_rows) loop\r
    begin\r
      ph := public.biz_norm_phone(r->>'phone'); em := public.biz_norm_email(r->>'email');\r
      insert into public.biz_contacts (shop_id, name, tags, city, source, claimed)\r
      values (p_shop, left(coalesce(nullif(trim(r->>'name'), ''), split_part(em, '@', 1), ph, 'Cliente'), 80),\r
        coalesce(array(select left(x, 40) from jsonb_array_elements_text(case when jsonb_typeof(r->'tags') = 'array' then r->'tags' else '[]' end) x limit 20), '{}'),\r
        left(coalesce(r->>'city', ''), 60), 'panel',\r
        jsonb_build_object('phones', case when ph is null then '[]'::jsonb else jsonb_build_array(ph) end,\r
                           'emails', case when em is null then '[]'::jsonb else jsonb_build_array(em) end));\r
      n := n + 1;\r
    exception when others then null; -- dato inválido: se salta\r
    end;\r
  end loop;\r
  return n;\r
end $$;\r
\r
-- Estadísticas del negocio (supervisor o más). p_days: 1 a 366.\r
create or replace function public.biz_stats(p_shop uuid, p_days int default 30) returns jsonb\r
language plpgsql stable security definer set search_path = public as $$\r
declare since timestamptz; d int := least(greatest(coalesce(p_days, 30), 1), 366); wa jsonb; lim int; month0 timestamptz; out jsonb;\r
begin\r
  if public.nx_shop_rank(p_shop) < 3 then raise exception 'Las estadísticas son para supervisores, administradores y el dueño'; end if;\r
  since := date_trunc('day', now()) - make_interval(days => d - 1);\r
  month0 := date_trunc('month', now() at time zone 'utc') at time zone 'utc';\r
  select a.data->'settings'->'nexo'->'whatsapp' into wa from public.shop_admin a where a.shop_id = p_shop;\r
  lim := least(100000, greatest(1, coalesce(nullif(wa->>'freeLimit', '')::numeric::int, 1000)));\r
  with o as (\r
    select r.data, (r.data->>'createdAt')::timestamptz at_, coalesce((r.data->>'total')::numeric, 0) total,\r
      (r.data->>'payment') in ('pagado', 'pagada', 'paid') or exists (select 1 from public.payments y where y.shop_id = p_shop and y.order_id = r.id and y.status = 'APPROVED') paid\r
    from public.records r where r.shop_id = p_shop and r.kind = 'orders'\r
      and (r.data->>'createdAt')::timestamptz >= since and coalesce(r.data->>'payment', '') not in ('cancelado', 'reembolsado')\r
  ), m as (\r
    select cm.*, t.channel from public.chat_messages cm join public.chat_threads t on t.id = cm.thread_id\r
    where cm.shop_id = p_shop and cm.created_at >= since and cm.dir in ('in', 'out', 'bot')\r
  ), turns as ( -- primer mensaje de cada turno del cliente y la primera respuesta humana después\r
    select x.thread_id, x.created_at, (select row(y.created_at, y.sender)::text from public.chat_messages y where y.thread_id = x.thread_id and y.id > x.id and y.dir = 'out' and y.sender is not null order by y.id limit 1) ans\r
    from (select cm.*, lag(cm.dir) over (partition by cm.thread_id order by cm.id) prev from public.chat_messages cm where cm.shop_id = p_shop and cm.created_at >= since and cm.dir in ('in', 'out')) x\r
    where x.dir = 'in' and (x.prev is null or x.prev = 'out')\r
  ), resp as (\r
    select (split_part(trim(both '()' from ans), ',', 2))::uuid who,\r
      extract(epoch from ((trim(both '"' from split_part(trim(both '()' from ans), ',', 1)))::timestamptz - created_at)) / 60 mins\r
    from turns where ans is not null\r
  )\r
  select jsonb_build_object(\r
    'days', d, 'since', since,\r
    'sales', jsonb_build_object(\r
      'orders', (select count(*) from o), 'total', (select coalesce(sum(total), 0) from o),\r
      'paidOrders', (select count(*) from o where paid), 'paidTotal', (select coalesce(sum(total), 0) from o where paid),\r
      'avg', (select coalesce(round(avg(total)), 0) from o),\r
      'byDay', (select coalesce(jsonb_agg(jsonb_build_object('day', dd::date, 'orders', (select count(*) from o where o.at_::date = dd::date), 'total', (select coalesce(sum(total), 0) from o where o.at_::date = dd::date)) order by dd), '[]')\r
        from generate_series(since, date_trunc('day', now()), interval '1 day') dd),\r
      'bySource', (select coalesce(jsonb_object_agg(src, n), '{}') from (select coalesce(nullif(data->'utm'->>'source', ''), nullif(data->>'channel', ''), 'Directo') src, count(*) n from o group by 1) q)),\r
    'chats', jsonb_build_object(\r
      'newThreads', (select count(*) from public.chat_threads where shop_id = p_shop and created_at >= since),\r
      'inByChannel', (select coalesce(jsonb_object_agg(channel, n), '{}') from (select channel, count(*) n from m where dir = 'in' group by 1) q),\r
      'outByChannel', (select coalesce(jsonb_object_agg(channel, n), '{}') from (select channel, count(*) n from m where dir in ('out', 'bot') group by 1) q),\r
      'inByDay', (select coalesce(jsonb_agg(jsonb_build_object('day', dd::date, 'n', (select count(*) from m where m.dir = 'in' and m.created_at::date = dd::date)) order by dd), '[]')\r
        from generate_series(since, date_trunc('day', now()), interval '1 day') dd),\r
      'waiting', (select count(*) from public.chat_threads t where t.shop_id = p_shop and t.status <> 'cerrado' and t.last_in_at is not null\r
        and not exists (select 1 from public.chat_messages y where y.thread_id = t.id and y.dir in ('out', 'bot') and y.created_at >= t.last_in_at)),\r
      'autoReplies', (select count(*) from m where dir = 'bot')),\r
    'response', jsonb_build_object(\r
      'medianMin', (select round(percentile_cont(0.5) within group (order by mins)::numeric, 1) from resp),\r
      'answered', (select count(*) from resp), 'turns', (select count(*) from turns),\r
      'byAgent', (select coalesce(jsonb_agg(jsonb_build_object('user', who, 'name', coalesce(nullif((select name from public.shop_members sm where sm.shop_id = p_shop and sm.user_id = who), ''), (select name from public.nexo_profiles np where np.user_id = who), 'Dueño'),\r
          'replies', n, 'medianMin', med) order by med), '[]')\r
        from (select who, count(*) n, round(percentile_cont(0.5) within group (order by mins)::numeric, 1) med from resp group by who) q)),\r
    'whatsapp', jsonb_build_object('replyOnly', coalesce((wa->>'replyOnly')::boolean, false), 'limit', lim, 'capOn', coalesce(wa->>'freeCap', 'true') <> 'false',\r
      'usedThisMonth', (select count(*) from public.chat_messages cm join public.chat_threads t on t.id = cm.thread_id where cm.shop_id = p_shop and t.channel = 'whatsapp' and cm.dir in ('out', 'bot') and cm.created_at >= month0)),\r
    'posts', jsonb_build_object(\r
      'byStatus', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from public.biz_posts where shop_id = p_shop and coalesce(scheduled_at, created_at) >= since group by 1) q),\r
      'top', (select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('id', id, 'body', left(body, 120), 'at', scheduled_at, 'networks', networks, 'results', results) x\r
        from public.biz_posts where shop_id = p_shop and status = 'publicada' and scheduled_at >= since order by scheduled_at desc limit 8) q)),\r
    'funnel', jsonb_build_object(\r
      'conversations', (select count(*) from public.chat_threads where shop_id = p_shop and created_at >= since),\r
      'contacts', (select count(distinct ct.contact_id) from public.biz_contact_threads ct join public.chat_threads t on t.id = ct.thread_id where ct.shop_id = p_shop and t.created_at >= since),\r
      'deals', (select count(*) from public.biz_deals where shop_id = p_shop and created_at >= since),\r
      'won', (select count(*) from public.biz_deals where shop_id = p_shop and won_at >= since),\r
      'wonValue', (select coalesce(sum(value), 0) from public.biz_deals where shop_id = p_shop and won_at >= since),\r
      'buyers', (select count(distinct c.id) from public.biz_contacts c join o on (public.biz_norm_phone(o.data->'customer'->>'phone') = any(c.phones) or public.biz_norm_email(o.data->'customer'->>'email') = any(c.emails))\r
        where c.shop_id = p_shop and c.merged_into is null and exists (select 1 from public.biz_contact_threads ct where ct.contact_id = c.id)),\r
      'fromAds', (select count(*) from o where coalesce(data->'utm'->>'medium', '') ~* '(cpc|paid|ads?|social_paid)' or coalesce(data->'utm'->>'source', '') ~* '(facebook|instagram|meta|fb|ig)_?ads?')),\r
    'pipeline', (select coalesce(jsonb_object_agg(stage, jsonb_build_object('n', n, 'value', v)), '{}') from (select stage, count(*) n, sum(value) v from public.biz_deals where shop_id = p_shop group by 1) q)\r
  ) into out;\r
  return out;\r
end $$;\r
\r
-- Lo de hoy para la pantalla de Inicio (cualquier nivel del equipo).\r
create or replace function public.biz_today(p_shop uuid) returns jsonb\r
language plpgsql stable security definer set search_path = public as $$\r
declare d0 timestamptz := date_trunc('day', now()); r int := public.nx_shop_rank(p_shop);\r
begin\r
  if r < 1 then raise exception 'Sin permiso'; end if;\r
  return jsonb_build_object(\r
    'waiting', (select count(*) from public.chat_threads t where t.shop_id = p_shop and t.status <> 'cerrado' and t.last_in_at is not null\r
      and not exists (select 1 from public.chat_messages y where y.thread_id = t.id and y.dir in ('out', 'bot') and y.created_at >= t.last_in_at)),\r
    'unread', (select count(*) from public.chat_threads where shop_id = p_shop and unread > 0),\r
    'mine', (select count(*) from public.chat_threads where shop_id = p_shop and assignee = auth.uid() and status <> 'cerrado'),\r
    'tasksDue', (select count(*) from public.chat_tasks where shop_id = p_shop and not done and due_at < now() + interval '1 day'),\r
    'newContacts', (select count(*) from public.biz_contacts where shop_id = p_shop and created_at >= d0 and merged_into is null),\r
    'nextPosts', (select coalesce(jsonb_agg(x order by x->>'at'), '[]') from (select jsonb_build_object('id', id, 'body', left(body, 90), 'at', scheduled_at, 'networks', networks, 'status', status) x\r
      from public.biz_posts where shop_id = p_shop and status in ('programada', 'fallida') order by scheduled_at limit 4) q),\r
    -- Ventas solo para supervisor o más (montos del negocio).\r
    'sales', case when r >= 3 then (select jsonb_build_object('orders', count(*), 'total', coalesce(sum((data->>'total')::numeric), 0))\r
      from public.records where shop_id = p_shop and kind = 'orders' and (data->>'createdAt')::timestamptz >= d0 and coalesce(data->>'payment', '') not in ('cancelado', 'reembolsado')) end,\r
    'whatsapp', case when r >= 3 then (select jsonb_build_object('used', (select count(*) from public.chat_messages cm join public.chat_threads t on t.id = cm.thread_id\r
        where cm.shop_id = p_shop and t.channel = 'whatsapp' and cm.dir in ('out', 'bot') and cm.created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc'),\r
        'limit', least(100000, greatest(1, coalesce(nullif(a.data->'settings'->'nexo'->'whatsapp'->>'freeLimit', '')::numeric::int, 1000))),\r
        'replyOnly', coalesce((a.data->'settings'->'nexo'->'whatsapp'->>'replyOnly')::boolean, false))\r
      from public.shop_admin a where a.shop_id = p_shop) end);\r
end $$;\r
\r
revoke execute on function public.biz_contact_orders(uuid), public.biz_duplicates(uuid), public.biz_merge(uuid, uuid), public.biz_confirm(uuid, text, text),\r
  public.biz_import(uuid, jsonb), public.biz_stats(uuid, int), public.biz_today(uuid) from public, anon;\r
grant execute on function public.biz_contact_orders(uuid), public.biz_duplicates(uuid), public.biz_merge(uuid, uuid), public.biz_confirm(uuid, text, text),\r
  public.biz_import(uuid, jsonb), public.biz_stats(uuid, int), public.biz_today(uuid) to authenticated;\r
\r
-- Endurecer: los disparadores no se llaman desde la API y las funciones de formato tienen search_path fijo.\r
revoke execute on function public.biz_deal_touch(), public.biz_note_author(), public.biz_on_thread(), public.biz_contact_keys(), public.biz_post_touch() from public, anon, authenticated;\r
alter function public.biz_norm_phone(text) set search_path = public;\r
alter function public.biz_tail(text) set search_path = public;\r
alter function public.biz_norm_email(text) set search_path = public;\r
\r
-- Tiempo real para contactos y oportunidades (RLS decide quién los recibe).\r
do $$ begin\r
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then\r
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'biz_contacts') then execute 'alter publication supabase_realtime add table public.biz_contacts'; end if;\r
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'biz_deals') then execute 'alter publication supabase_realtime add table public.biz_deals'; end if;\r
  end if;\r
end $$;\r
\r
-- Contactos para los chats que ya existían.\r
do $$ declare t public.chat_threads; begin\r
  for t in select * from public.chat_threads where not exists (select 1 from public.biz_contact_threads ct where ct.thread_id = chat_threads.id) order by created_at loop\r
    perform public.biz_link_thread(t);\r
  end loop;\r
end $$;\r
-- ---------- NexSocial: código de conexión (migración 2026-12-23-nexsocial-conexion) ----------\r
create table if not exists public.nexsocial_links (\r
  id uuid primary key default gen_random_uuid(),\r
  shop_id uuid not null references public.shops(id) on delete cascade,\r
  code_hash text not null unique,\r
  created_at timestamptz not null default now(),\r
  expires_at timestamptz not null default now() + interval '10 minutes',\r
  used_at timestamptz\r
);\r
alter table public.nexsocial_links enable row level security;\r
revoke all on public.nexsocial_links from anon, authenticated;\r
\r
-- Solo el dueño. Un código vivo por tienda: crear uno nuevo anula el anterior.\r
create or replace function public.nexsocial_link_create(p_shop uuid) returns jsonb\r
language plpgsql volatile security definer set search_path = public as $$\r
declare letters text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; raw bytea; v_code text := ''; rec public.nexsocial_links;\r
begin\r
  if not public.nx_is_owner(p_shop) then raise exception 'Solo el dueño de la tienda puede conectarla con NexSocial'; end if;\r
  delete from public.nexsocial_links where shop_id = p_shop and used_at is null;\r
  raw := decode(replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), 'hex');\r
  for i in 0..9 loop v_code := v_code || substr(letters, (get_byte(raw, i) % 32) + 1, 1); end loop;\r
  insert into public.nexsocial_links (shop_id, code_hash) values (p_shop, public.nx_sha(v_code)) returning * into rec;\r
  return jsonb_build_object('code', v_code, 'expires_at', rec.expires_at);\r
end $$;\r
\r
-- Lo llama el servidor de NexSocial con la clave pública. Devuelve la tienda una sola vez.\r
-- Sin freno global (lo podría gastar cualquiera): 10 caracteres de 32 símbolos y 10 minutos de vida\r
-- hacen inviable adivinarlo; NexSocial limita además los intentos de cada cuenta.\r
create or replace function public.nexsocial_link_redeem(p_code text) returns jsonb\r
language plpgsql volatile security definer set search_path = public as $$\r
declare v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')); l public.nexsocial_links; s public.shops;\r
begin\r
  select * into l from public.nexsocial_links where code_hash = public.nx_sha(v_code) and used_at is null and expires_at > now() and length(v_code) = 10 for update;\r
  if l.id is null then return null; end if;\r
  update public.nexsocial_links set used_at = now() where id = l.id;\r
  select * into s from public.shops where id = l.shop_id;\r
  return jsonb_build_object('slug', s.slug, 'name', s.name, 'code', s.code);\r
end $$;\r
\r
revoke execute on function public.nexsocial_link_create(uuid) from public, anon;\r
grant execute on function public.nexsocial_link_create(uuid) to authenticated;\r
revoke execute on function public.nexsocial_link_redeem(text) from public;\r
grant execute on function public.nexsocial_link_redeem(text) to anon, authenticated;\r
\r
-- Nexlora Business · programador de publicaciones. Cada 5 minutos la base le pide a la función «business»\r
-- que publique en Instagram/Facebook lo que ya venció. Solo llama si hay algo pendiente.\r
-- Reutiliza la clave interna de Nexo (nexo_internal) y la URL de funciones (nexo_settings.functions_url).\r
-- Se puede correr varias veces. Deshacer: 2026-12-26-business-publicar-deshacer.sql\r
create or replace function public.biz_publish_tick() returns void\r
language plpgsql volatile security definer set search_path = public as $$\r
declare k text; base text;\r
begin\r
  if not exists (select 1 from public.biz_posts where status = 'programada' and scheduled_at <= now() and networks && array['instagram', 'facebook']::text[]) then return; end if;\r
  select secret into k from public.nexo_internal where id = 1;\r
  base := current_setting('app.nexo_url', true);\r
  if coalesce(base, '') = '' then base := (select value from public.nexo_settings where key = 'functions_url'); end if;\r
  if coalesce(base, '') = '' or k is null then return; end if;\r
  perform net.http_post(url := base || '/business?accion=vencidas', body := '{}'::jsonb,\r
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-nexo-internal', k));\r
end $$;\r
revoke execute on function public.biz_publish_tick() from public, anon, authenticated;\r
do $$ begin\r
  if exists (select 1 from pg_extension where extname = 'pg_cron') then\r
    perform cron.unschedule(jobid) from cron.job where jobname = 'biz-publicar';\r
    perform cron.schedule('biz-publicar', '*/5 * * * *', 'select public.biz_publish_tick()');\r
  end if;\r
end $$;\r
\r
-- Nexlora Business · embudo de anuncios: chats que llegaron desde un anuncio o publicación de Meta\r
-- (Nexo guarda el «referral» en chat_messages.meta), cuáles anuncios traen más y cuántos compraron.\r
-- Supervisor o más. Se puede correr varias veces. Deshacer: 2026-12-26-business-anuncios-deshacer.sql\r
create or replace function public.biz_ads(p_shop uuid, p_days int default 30) returns jsonb\r
language plpgsql stable security definer set search_path = public as $$\r
declare since timestamptz := date_trunc('day', now()) - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 366) - 1);\r
begin\r
  if public.nx_shop_rank(p_shop) < 3 then raise exception 'Las estadísticas son para supervisores, administradores y el dueño'; end if;\r
  return (with ref as (\r
    select distinct on (cm.thread_id) cm.thread_id, t.channel, cm.meta->'referral' r\r
    from public.chat_messages cm join public.chat_threads t on t.id = cm.thread_id\r
    where cm.shop_id = p_shop and cm.dir = 'in' and cm.created_at >= since and cm.meta ? 'referral'\r
    order by cm.thread_id, cm.id\r
  ), buyers as (\r
    select distinct ct.thread_id from ref join public.biz_contact_threads ct on ct.thread_id = ref.thread_id\r
    join public.biz_contacts c on c.id = ct.contact_id\r
    where exists (select 1 from public.records o where o.shop_id = p_shop and o.kind = 'orders' and (o.data->>'createdAt')::timestamptz >= since\r
      and (public.biz_norm_phone(o.data->'customer'->>'phone') = any(c.phones) or public.biz_norm_email(o.data->'customer'->>'email') = any(c.emails)))\r
  )\r
  select jsonb_build_object(\r
    'chats', (select count(*) from ref),\r
    'buyers', (select count(*) from buyers),\r
    'byChannel', (select coalesce(jsonb_object_agg(channel, n), '{}') from (select channel, count(*) n from ref group by 1) q),\r
    'top', (select coalesce(jsonb_agg(jsonb_build_object('headline', h, 'source', src, 'url', u, 'n', n, 'buyers', b) order by n desc), '[]') from (\r
      select coalesce(nullif(r->>'headline', ''), nullif(r->>'id', ''), 'Anuncio sin nombre') h, r->>'source' src, r->>'url' u, count(*) n,\r
        count(*) filter (where thread_id in (select thread_id from buyers)) b\r
      from ref group by 1, 2, 3 order by count(*) desc limit 6) q)));\r
end $$;\r
revoke execute on function public.biz_ads(uuid, int) from public, anon;\r
grant execute on function public.biz_ads(uuid, int) to authenticated;\r
\r
-- ---------- Business: días con hora de Colombia (migración 2026-12-28-business-hora-colombia) ----------\r
alter function public.biz_today(uuid) set timezone to 'America/Bogota';\r
alter function public.biz_stats(uuid, int) set timezone to 'America/Bogota';\r
alter function public.biz_ads(uuid, int) set timezone to 'America/Bogota';\r
\r
-- ---------- NexSocial: ¿ya usó el código? (migración 2026-12-28-nexsocial-estado) ----------\r
create or replace function public.nexsocial_link_status(p_shop uuid) returns jsonb\r
language plpgsql stable security definer set search_path = public as $$\r
begin\r
  if public.nx_shop_rank(p_shop) < 1 then raise exception 'Sin permiso'; end if;\r
  return jsonb_build_object('linked_at', (select max(used_at) from public.nexsocial_links where shop_id = p_shop));\r
end $$;\r
revoke execute on function public.nexsocial_link_status(uuid) from public, anon;\r
grant execute on function public.nexsocial_link_status(uuid) to authenticated;\r
\r
-- WhatsApp con nombre de usuario (28/12/2026): Meta puede ocultar el celular del cliente y mandar solo su identificador\r
-- (BSUID, por ejemplo US.13491208655302741918). wa_user lo guarda; address sigue siendo el celular y, si no se conoce, el identificador.\r
alter table public.chat_threads add column if not exists wa_user text;\r
create unique index if not exists chat_threads_wa_user on public.chat_threads (shop_id, wa_user) where wa_user is not null;\r
\r
create or replace function public.nexo_inbound(p_shop uuid, p_channel text, p_address text, p_name text, p_body text, p_ext text, p_meta jsonb) returns bigint\r
language plpgsql volatile security definer set search_path = public as $$\r
declare tid uuid; mid bigint; ph text := left(coalesce(p_address, ''), 120); wu text; un text; byu public.chat_threads; byp public.chat_threads;\r
begin\r
  if p_channel not in ('whatsapp', 'sms', 'email', 'messenger', 'instagram') then raise exception 'canal'; end if;\r
  if p_channel = 'whatsapp' then\r
    wu := nullif(left(coalesce(p_meta->>'waUser', ''), 200), ''); un := nullif(left(coalesce(p_meta->>'waName', ''), 60), '');\r
  end if;\r
  if ph = '' and wu is null then raise exception 'sin remitente'; end if;\r
  if wu is not null then\r
    -- Dos mensajes seguidos de la misma persona no pueden crear dos chats.\r
    perform pg_advisory_xact_lock(hashtextextended(p_shop::text || wu, 0));\r
    select * into byu from public.chat_threads where shop_id = p_shop and channel = 'whatsapp' and wa_user = wu;\r
    if ph <> '' then select * into byp from public.chat_threads where shop_id = p_shop and channel = 'whatsapp' and address = ph; end if;\r
    if byp.id is not null then\r
      -- Ya había un chat con ese celular: sigue siendo el principal. El otro queda como historial, sin borrar nada.\r
      if byu.id is not null and byu.id <> byp.id then update public.chat_threads set wa_user = null where id = byu.id; end if;\r
      if byp.wa_user is distinct from wu then update public.chat_threads set wa_user = wu where id = byp.id; end if;\r
      tid := byp.id;\r
    elsif byu.id is not null then\r
      if ph <> '' then update public.chat_threads set address = ph where id = byu.id; end if; -- Meta ya mostró el celular\r
      tid := byu.id;\r
    end if;\r
  end if;\r
  if tid is not null then\r
    update public.chat_threads set last_in_at = now(), last_at = now(), name = case when name = '' then left(coalesce(p_name, ''), 80) else name end where id = tid;\r
  else\r
    insert into public.chat_threads as t (shop_id, channel, address, name, wa_user, last_in_at, last_at)\r
      values (p_shop, p_channel, coalesce(nullif(ph, ''), wu), left(coalesce(p_name, ''), 80), wu, now(), now())\r
      on conflict (shop_id, channel, address) where channel <> 'web'\r
      do update set last_in_at = now(), last_at = now(), name = case when t.name = '' then excluded.name else t.name end, wa_user = coalesce(excluded.wa_user, t.wa_user)\r
      returning id into tid;\r
  end if;\r
  if un is not null then update public.chat_threads set contact = contact || jsonb_build_object('username', un) where id = tid and contact->>'username' is distinct from un; end if;\r
  insert into public.chat_messages (shop_id, thread_id, dir, body, meta, ext_id, sender)\r
    values (p_shop, tid, 'in', left(coalesce(nullif(btrim(p_body), ''), '[mensaje sin texto]'), 4096), coalesce(p_meta, '{}') - 'waUser' - 'waName', nullif(p_ext, ''), null)\r
    on conflict (shop_id, ext_id) where ext_id is not null do nothing\r
    returning id into mid;\r
  return mid;\r
end $$;\r
\r
-- El cliente cambió de número: Meta le da otro identificador. El chat sigue siendo el mismo y queda una nota interna.\r
create or replace function public.nexo_wa_moved(p_shop uuid, p_prev text, p_from text, p_user text, p_phone text, p_ext text) returns boolean\r
language plpgsql volatile security definer set search_path = public as $$\r
declare t public.chat_threads; adr text := coalesce(nullif(p_phone, ''), nullif(p_user, ''));\r
begin\r
  if exists (select 1 from public.chat_messages where shop_id = p_shop and ext_id = p_ext) then return true; end if;\r
  select * into t from public.chat_threads where shop_id = p_shop and channel = 'whatsapp'\r
    and ((coalesce(p_prev, '') <> '' and wa_user = p_prev) or (coalesce(p_from, '') <> '' and address = p_from))\r
    order by (wa_user is not distinct from p_prev) desc limit 1;\r
  if t.id is null or adr is null then return false; end if;\r
  -- Si esa persona ya escribió desde el número nuevo, hay otro chat: no se tocan, solo queda la nota.\r
  if not exists (select 1 from public.chat_threads where shop_id = p_shop and channel = 'whatsapp' and id <> t.id and (address = adr or wa_user = nullif(p_user, ''))) then\r
    update public.chat_threads set address = adr, wa_user = coalesce(nullif(p_user, ''), wa_user) where id = t.id;\r
  end if;\r
  insert into public.chat_messages (shop_id, thread_id, dir, body, meta, ext_id) values (p_shop, t.id, 'note', 'Este cliente cambió de número de WhatsApp.' || case when coalesce(p_phone, '') <> '' then ' El nuevo es +' || p_phone || '.' else ' Meta todavía no muestra el nuevo.' end, '{"by":"Nexo"}', nullif(p_ext, ''))\r
    on conflict (shop_id, ext_id) where ext_id is not null do nothing;\r
  return true;\r
end $$;\r
revoke execute on function public.nexo_wa_moved(uuid, text, text, text, text, text) from public, anon, authenticated;\r
do $$ begin\r
  if exists (select 1 from pg_roles where rolname = 'service_role') then\r
    execute 'grant execute on function public.nexo_wa_moved(uuid, text, text, text, text, text) to service_role';\r
  end if;\r
end $$;\r
\r
create or replace function public.biz_thread_keys(t public.chat_threads) returns text[]\r
language plpgsql stable security definer set search_path = public as $$\r
declare k text[] := '{}'; em text;\r
begin\r
  -- WhatsApp entrega el número completo con indicativo (sin «+»): se usa tal cual. Solo cuenta como verificado\r
  -- cuando la persona ya escribió desde ese número (un chat que inició la tienda puede ser a cualquier número).\r
  if t.channel = 'whatsapp' and t.last_in_at is not null and t.address ~ '^\\+?\\d+$' and public.biz_norm_phone('+' || t.address) is not null then k := k || ('tel:' || public.biz_norm_phone('+' || t.address)); end if;\r
  if t.channel = 'whatsapp' and t.wa_user is not null then k := k || ('wa:' || t.wa_user); end if; -- identificador de Meta (sirve aunque no muestre el celular)\r
  if t.channel = 'instagram' and t.address <> '' then k := k || ('ig:' || t.address); end if;\r
  if t.channel = 'messenger' and t.address <> '' then k := k || ('fb:' || t.address); end if;\r
  if t.channel = 'nexsocial' and t.address <> '' then k := k || ('ns:' || t.address); end if;\r
  if t.customer_id is not null then\r
    k := k || ('uid:' || t.customer_id::text);\r
    select public.biz_norm_email(email) into em from auth.users where id = t.customer_id and email_confirmed_at is not null; -- correo confirmado por la cuenta\r
    if em is not null then k := k || ('mail:' || em); end if;\r
  end if;\r
  return k;\r
end $$;\r
\r
create or replace function public.biz_link_thread(t public.chat_threads) returns uuid\r
language plpgsql volatile security definer set search_path = public as $$\r
declare cid uuid; k text[]; ph text; em text; nm text; cl jsonb;\r
begin\r
  k := public.biz_thread_keys(t);\r
  ph := case when t.channel = 'whatsapp' and t.last_in_at is not null and t.address ~ '^\\+?\\d+$' then public.biz_norm_phone('+' || t.address) end;\r
  select public.biz_norm_email(email) into em from auth.users where id = t.customer_id and email_confirmed_at is not null;\r
  select contact_id into cid from public.biz_contact_threads where thread_id = t.id;\r
  if cid is not null then\r
    -- Puede llegar una identidad nueva (p. ej. el cliente inició sesión): se suma, sin unir con otros.\r
    update public.biz_contacts set keys = (select coalesce(array_agg(distinct x), '{}') from unnest(keys || k) x),\r
      phones = case when ph is null or ph = any(phones) then phones else phones || ph end,\r
      emails = case when em is null or em = any(emails) then emails else emails || em end,\r
      verified = (select coalesce(array_agg(distinct x), '{}') from unnest(verified || array(select x from unnest(k) x where x ~ '^(tel|mail):')) x),\r
      last_at = greatest(last_at, t.last_at), name = case when name = '' then left(t.name, 80) else name end\r
      where id = cid and (not keys @> k or not verified @> array(select x from unnest(k) x where x ~ '^(tel|mail):') or last_at < t.last_at or name = '');\r
    return cid;\r
  end if;\r
  if array_length(k, 1) > 0 then\r
    select id into cid from public.biz_contacts where shop_id = t.shop_id and merged_into is null and keys && k order by created_at limit 1;\r
  end if;\r
  if cid is null then\r
    nm := left(coalesce(nullif(btrim(t.name), ''), nullif(btrim(t.contact->>'name'), ''),\r
      case when t.channel = 'email' then split_part(t.address, '@', 1) when t.channel = 'whatsapp' and t.address !~ '^\\+?\\d+$' then coalesce('@' || nullif(t.contact->>'username', ''), 'Cliente de WhatsApp') when t.channel in ('whatsapp', 'sms') then '+' || t.address else 'Visitante' end), 80);\r
    cl := jsonb_build_object(\r
      'phones', to_jsonb(array_remove(array[case when t.channel = 'sms' or (t.channel = 'whatsapp' and t.last_in_at is null and t.address ~ '^\\+?\\d+$') then public.biz_norm_phone('+' || t.address) end, public.biz_norm_phone(t.contact->>'phone')], null)),\r
      'emails', to_jsonb(array_remove(array[case when t.channel = 'email' then public.biz_norm_email(t.address) end, public.biz_norm_email(t.contact->>'email')], null)));\r
    insert into public.biz_contacts (shop_id, name, phones, emails, keys, verified, claimed, source, last_at)\r
      values (t.shop_id, nm, array_remove(array[ph], null), array_remove(array[em], null), k, array(select x from unnest(k) x where x ~ '^(tel|mail):'), cl, t.channel, t.last_at)\r
      returning id into cid;\r
  else\r
    update public.biz_contacts set keys = (select coalesce(array_agg(distinct x), '{}') from unnest(keys || k) x),\r
      phones = case when ph is null or ph = any(phones) then phones else phones || ph end,\r
      emails = case when em is null or em = any(emails) then emails else emails || em end,\r
      verified = (select coalesce(array_agg(distinct x), '{}') from unnest(verified || array(select x from unnest(k) x where x ~ '^(tel|mail):')) x),\r
      last_at = greatest(last_at, t.last_at) where id = cid;\r
  end if;\r
  insert into public.biz_contact_threads (thread_id, contact_id, shop_id) values (t.id, cid, t.shop_id) on conflict (thread_id) do nothing;\r
  return cid;\r
exception when others then\r
  raise warning 'biz_link_thread: %', sqlerrm;\r
  return null;\r
end $$;\r
\r
create or replace function public.biz_on_thread() returns trigger\r
language plpgsql security definer set search_path = public as $$\r
begin\r
  if tg_op = 'INSERT' or new.customer_id is distinct from old.customer_id or (old.last_in_at is null and new.last_in_at is not null) or new.name is distinct from old.name\r
     or new.contact is distinct from old.contact or new.address is distinct from old.address or new.wa_user is distinct from old.wa_user or new.last_at > old.last_at + interval '1 minute' then\r
    perform public.biz_link_thread(new);\r
  end if;\r
  return new;\r
end $$;\r
\r
-- ---------- Business publica en NexSocial (migración 2026-12-29-nexsocial-publicar) ----------\r
-- La función «business» deja aquí lo que se quiere publicar y recibe un permiso de un solo uso (2 minutos).\r
-- A NexSocial solo le llega el permiso: lo canjea con la clave pública y lee la tienda, el texto y las fotos.\r
-- Solo se guarda el hash del permiso. Se puede correr varias veces. Deshacer: 2026-12-29-nexsocial-publicar-deshacer.sql\r
create table if not exists public.nexsocial_tickets (\r
  token_hash text primary key,\r
  shop_id uuid not null references public.shops(id) on delete cascade,\r
  payload jsonb not null,\r
  expires_at timestamptz not null default now() + interval '2 minutes'\r
);\r
alter table public.nexsocial_tickets enable row level security;\r
revoke all on public.nexsocial_tickets from anon, authenticated;\r
\r
create or replace function public.nexsocial_ticket_create(p_shop uuid, p_payload jsonb) returns text\r
language plpgsql volatile security definer set search_path = public as $$\r
declare v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');\r
begin\r
  delete from public.nexsocial_tickets where expires_at < now();\r
  insert into public.nexsocial_tickets (token_hash, shop_id, payload) values (public.nx_sha(v_token), p_shop, p_payload);\r
  return v_token;\r
end $$;\r
revoke execute on function public.nexsocial_ticket_create(uuid, jsonb) from public, anon, authenticated;\r
do $$ begin\r
  if exists (select 1 from pg_roles where rolname = 'service_role') then\r
    execute 'grant execute on function public.nexsocial_ticket_create(uuid, jsonb) to service_role';\r
  end if;\r
end $$;\r
\r
-- Lo llama el servidor de NexSocial. El permiso se borra al canjearlo: sirve una vez. 64 cifras hexadecimales no se adivinan.\r
create or replace function public.nexsocial_ticket_redeem(p_ticket text) returns jsonb\r
language plpgsql volatile security definer set search_path = public as $$\r
declare t public.nexsocial_tickets; s public.shops;\r
begin\r
  if coalesce(p_ticket, '') !~ '^[0-9a-f]{64}$' then return null; end if;\r
  delete from public.nexsocial_tickets where token_hash = public.nx_sha(p_ticket) returning * into t;\r
  if t.token_hash is null or t.expires_at < now() then return null; end if;\r
  select * into s from public.shops where id = t.shop_id;\r
  return t.payload || jsonb_build_object('slug', s.slug, 'code', s.code);\r
end $$;\r
revoke execute on function public.nexsocial_ticket_redeem(text) from public;\r
grant execute on function public.nexsocial_ticket_redeem(text) to anon, authenticated;\r
\r
-- El programador también despierta por lo que va a NexSocial.\r
create or replace function public.biz_publish_tick() returns void\r
language plpgsql volatile security definer set search_path = public as $$\r
declare k text; base text;\r
begin\r
  if not exists (select 1 from public.biz_posts where status = 'programada' and scheduled_at <= now() and networks && array['instagram', 'facebook', 'nexsocial']::text[]) then return; end if;\r
  select secret into k from public.nexo_internal where id = 1;\r
  base := current_setting('app.nexo_url', true);\r
  if coalesce(base, '') = '' then base := (select value from public.nexo_settings where key = 'functions_url'); end if;\r
  if coalesce(base, '') = '' or k is null then return; end if;\r
  perform net.http_post(url := base || '/business?accion=vencidas', body := '{}'::jsonb,\r
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-nexo-internal', k));\r
end $$;\r
revoke execute on function public.biz_publish_tick() from public, anon, authenticated;\r
\r
-- Si una red falló y las otras salieron, al reprogramar se recuerda lo que ya salió: no se publica dos veces.\r
create or replace function public.biz_post_touch() returns trigger\r
language plpgsql set search_path = public as $$\r
begin\r
  new.updated_at := now();\r
  if tg_op = 'UPDATE' and new.status = 'programada' and old.status = 'fallida' then\r
    new.tries := 0;\r
    new.results := (select coalesce(jsonb_object_agg(key, value), '{}') from jsonb_each(old.results) where jsonb_typeof(value) = 'object' and value ? 'id');\r
  end if;\r
  return new;\r
end $$;\r
\r
-- ---------- Ruta de búsqueda fija ----------\r
-- Las funciones de cálculo buscan siempre en el esquema public (aviso 0011 de Supabase). No cambia lo que hacen.\r
do $$ declare f regprocedure; begin\r
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.proname in (\r
    'nx_class', 'nx_code_error', 'nx_combines', 'nx_combines_all', 'nx_combos', 'nx_esc', 'nx_items_html', 'nx_line_in', 'nx_lines', 'nx_live', 'nx_money', 'nx_need', 'nx_okwith', 'nx_phone', 'nx_prod_offs', 'nx_rule', 'nx_same_person', 'nx_sha', 'nx_value', 'nx_wompi_mode') loop\r
    execute format('alter function %s set search_path = public', f);\r
  end loop;\r
end $$;\r
`;export{e as default};
