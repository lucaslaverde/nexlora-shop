-- =====================================================================
-- Nexlora Shop · actualización del 20 de diciembre de 2026
-- Qué hace: cambia 2 funciones que ya existen (nx_price y place_order) y crea 2 funciones
-- nuevas pequeñas (nx_class y nx_combines). NO crea, borra ni cambia tablas, y NO toca
-- productos, pedidos, clientes, descuentos ni ajustes de ninguna tienda.
--
-- Con esto el servidor (la tienda pública, p. ej. Nexlora 3D) cobra igual que el panel nuevo:
--   1. Respeta «Se combina con» de cada descuento (si no se combinan, queda el que más ahorra).
--   2. Aplica el envío gratis automático (monto mínimo y, si se eligen, solo ciertos departamentos).
--   3. Contra entrega: respeta el pedido mínimo y suma el recargo, si lo activas.
-- Los descuentos que ya tienes y no tienen «Se combina con» siguen funcionando igual que hoy.
--
-- Cómo correrlo: Supabase → tu proyecto → SQL Editor → New query → pega TODO este archivo → Run.
-- Va dentro de una transacción: si algo falla, no queda nada a medias.
-- Para deshacerlo: corre el archivo «...-deshacer.sql» que va al lado.
-- =====================================================================
begin;

-- ---------- Clases y combinaciones (gemelo de dClass() y combines() en pricing.js) ----------
-- Sin `combinesWith` el descuento se combina con todo, como antes.
create or replace function public.nx_class(d jsonb) returns text
language sql immutable as $$
  select case when d->>'type' = 'envio' then 'envio'
    when d->>'type' in ('escalonado', 'bxgy') or coalesce(d->>'scope', 'todo') <> 'todo' then 'producto' else 'pedido' end;
$$;
create or replace function public.nx_combines(a jsonb, b jsonb) returns boolean
language sql immutable as $$
  select a is null or b is null or jsonb_typeof(a) <> 'object' or jsonb_typeof(b) <> 'object' or (
    (jsonb_typeof(a->'combinesWith') is distinct from 'object' or coalesce((a->'combinesWith'->>public.nx_class(b))::boolean, false))
    and (jsonb_typeof(b->'combinesWith') is distinct from 'object' or coalesce((b->'combinesWith'->>public.nx_class(a))::boolean, false)));
$$;

create or replace function public.nx_price(p_shop uuid, doc jsonb, lines jsonb, opts jsonb) returns jsonb
language plpgsql stable set search_path = public as $$
declare
  subtotal numeric := 0; tier_disc numeric := 0; tier_lines jsonb := '{}'; any_noncomb boolean := false;
  d jsonb; l jsonb; t jsonb; units int; off numeric; cur numeric;
  code jsonb; code_err text; code_disc numeric := 0; free_ship boolean := false; base numeric; code_note text := '';
  auto jsonb; auto_disc numeric := 0; rr jsonb; miss int;
  sh jsonb; zone jsonb; r jsonb; ship numeric := 0; after numeric; total numeric;
  c jsonb; cod_ok boolean := true; cod_why text; dep text := coalesce(opts->>'department', '');
  auto_ship jsonb; cod_fee numeric := 0;
begin
  select coalesce(sum((value->>'price')::numeric * (value->>'qty')::int), 0) into subtotal from jsonb_array_elements(lines);
  -- 1) Escalonado: cuenta juntas las unidades de todas las colecciones del descuento.
  for d in select value from jsonb_array_elements(coalesce(doc->'discounts', '[]')) where value->>'type' = 'escalonado' and public.nx_live(value, now()) loop
    select coalesce(sum((value->>'qty')::int), 0) into units from jsonb_array_elements(lines) where coalesce(d->'collections', '[]') ? (value->>'collection');
    if units = 0 then continue; end if;
    t := null;
    select value into t from jsonb_array_elements(coalesce(d->'tiers', '[]')) where (value->>'qty')::int <= units order by (value->>'qty')::int desc limit 1;
    if t is null then continue; end if;
    if not coalesce((d->>'combinable')::boolean, false) then any_noncomb := true; end if;
    for l in select value from jsonb_array_elements(lines) where coalesce(d->'collections', '[]') ? (value->>'collection') loop
      off := round((l->>'price')::numeric * (l->>'qty')::int * (t->>'pct')::numeric / 100);
      cur := coalesce((tier_lines->>(l->>'key'))::numeric, 0);
      if off > cur then tier_disc := tier_disc + off - cur; tier_lines := tier_lines || jsonb_build_object(l->>'key', off); end if;
    end loop;
  end loop;
  -- 2) Promoción automática: la que más descuenta (igual que priceCart).
  for d in select value from jsonb_array_elements(coalesce(doc->'discounts', '[]'))
      where coalesce((value->>'auto')::boolean, false) and value->>'type' in ('porcentaje', 'fijo', 'bxgy') and public.nx_live(value, now()) loop
    if subtotal < coalesce(nullif(d->>'minSubtotal', '')::numeric, 0) then continue; end if;
    if coalesce(nullif(d->>'limit', '')::int, 0) > 0 and greatest(coalesce((d->>'uses')::int, 0),
         coalesce((select c.uses from public.codes c where c.shop_id = p_shop and c.code = 'AUTO:' || (d->>'id')), 0)) >= (d->>'limit')::int then continue; end if;
    rr := public.nx_rule(d, lines, tier_lines, any_noncomb);
    if (rr->>'amount')::numeric > auto_disc then auto_disc := (rr->>'amount')::numeric; auto := d; end if;
  end loop;
  -- 3) Código (si el escalonado no es combinable, el código solo cubre las líneas sin escalonado).
  if coalesce(opts->>'code', '') <> '' then
    code := public.nx_find_code(p_shop, doc, opts->>'code');
    code_err := public.nx_code_error(doc, code, subtotal, opts->'contact');
    if code_err is null and coalesce((code->>'once')::boolean, false) and p_shop is not null and opts->'contact' is not null
       and exists (select 1 from public.records o where o.shop_id = p_shop and o.kind = 'orders' and upper(coalesce(o.data->>'code', '')) = upper(code->>'code')
                   and coalesce(o.data->>'payment', '') <> 'cancelado' and public.nx_same_person(o.data->'customer', opts->'contact')) then
      code_err := 'Ya usaste este código';
    end if;
    if code_err is null then
      rr := public.nx_rule(code, lines, tier_lines, any_noncomb);
      if (rr->>'units')::int < (rr->>'need')::int then
        miss := (rr->>'need')::int - (rr->>'units')::int;
        code_err := 'Te faltan ' || miss || ' producto' || case when miss = 1 then '' else 's' end || ' para usar este código';
      end if;
    end if;
    -- Combinaciones: si el código y la promoción automática no se suman, queda la que más ahorra.
    if code_err is null and auto is not null and not public.nx_combines(auto, code) then
      if code->>'type' <> 'envio' and (rr->>'amount')::numeric > auto_disc then auto := null; auto_disc := 0;
      else code_err := 'Este código no se combina con «' || coalesce(auto->>'title', '') || '», que ya está aplicada.'; end if;
    end if;
    if code_err is null then
      if any_noncomb and coalesce(code->>'scope', 'todo') = 'todo' then
        select coalesce(sum((value->>'price')::numeric * (value->>'qty')::int), 0) into base from jsonb_array_elements(lines) where coalesce((tier_lines->>(value->>'key'))::numeric, 0) = 0;
        if base < subtotal - tier_disc then code_note := 'El código no se suma a los productos que ya tienen descuento escalonado.'; end if;
      end if;
      if code->>'type' = 'envio' then free_ship := true;
      else code_disc := least((rr->>'amount')::numeric, subtotal - tier_disc - auto_disc); end if;
      if code->>'type' <> 'envio' and code_disc = 0 then
        code_note := case when (rr->>'units')::int = 0 and coalesce(code->>'scope', 'todo') <> 'todo' then 'Este código no aplica a los productos del carrito.' else 'Este código no aplica a productos que ya tienen descuento.' end;
      end if;
    else code := null; end if;
  end if;
  -- 4a) Envío gratis automático (monto mínimo y, si se eligen, solo ciertos departamentos).
  if not free_ship and coalesce(opts->>'method', 'envio') <> 'recoger' then
    select value into auto_ship from jsonb_array_elements(coalesce(doc->'discounts', '[]'))
      where coalesce((value->>'auto')::boolean, false) and value->>'type' = 'envio' and public.nx_live(value, now())
        and subtotal >= coalesce(nullif(value->>'minSubtotal', '')::numeric, 0)
        and not (coalesce(nullif(value->>'limit', '')::int, 0) > 0 and coalesce((value->>'uses')::int, 0) >= (value->>'limit')::int)
        and (jsonb_typeof(value->'shipDepartments') is distinct from 'array' or jsonb_array_length(value->'shipDepartments') = 0 or value->'shipDepartments' ? dep)
        and public.nx_combines(value, auto) and public.nx_combines(value, code)
      limit 1;
    if auto_ship is not null then free_ship := true; end if;
  end if;
  -- 4) Envío por departamento.
  after := subtotal - tier_disc - auto_disc - code_disc;
  sh := doc->'settings'->'shipping';
  if sh is null or jsonb_typeof(sh) <> 'object' then
    r := doc->'settings'->'shippingRates'->0;
    ship := case when r is null then 0 when coalesce(nullif(r->>'freeFrom', '')::numeric, 0) > 0 and after >= (r->>'freeFrom')::numeric then 0 else coalesce((r->>'price')::numeric, 0) end;
  elsif opts->>'method' = 'recoger' and coalesce((sh->'pickup'->>'enabled')::boolean, false) then ship := 0;
  else
    select value into zone from jsonb_array_elements(coalesce(sh->'zones', '[]')) where coalesce(value->'departments', '[]') ? dep limit 1;
    ship := case when zone is not null then coalesce((zone->>'price')::numeric, 0) else coalesce((sh->>'restPrice')::numeric, 0) end;
    if coalesce(nullif(sh->>'freeFrom', '')::numeric, 0) > 0 and after >= (sh->>'freeFrom')::numeric and not coalesce((zone->>'noFree')::boolean, false) then ship := 0; end if;
  end if;
  if free_ship then ship := 0; end if;
  total := greatest(0, after + ship);
  -- 5) Contra entrega.
  c := doc->'settings'->'cod';
  if c is null or not coalesce((c->>'enabled')::boolean, false) then cod_ok := false; cod_why := 'La tienda no ofrece pago contra entrega.';
  elsif dep <> '' and coalesce(c->'blockedDepartments', '[]') ? dep then cod_ok := false; cod_why := 'No hay pago contra entrega en ' || dep || '.';
  elsif coalesce(nullif(c->>'maxTotal', '')::numeric, 0) > 0 and total > (c->>'maxTotal')::numeric then cod_ok := false; cod_why := 'Contra entrega solo hasta ' || public.nx_money((c->>'maxTotal')::numeric) || '.';
  elsif coalesce(nullif(c->>'minTotal', '')::numeric, 0) > 0 and total < (c->>'minTotal')::numeric then cod_ok := false; cod_why := 'Contra entrega desde ' || public.nx_money((c->>'minTotal')::numeric) || '.';
  end if;
  -- Recargo de contra entrega: solo si el cliente elige pagar al recibir.
  if cod_ok and opts->>'pay' = 'contraentrega' then cod_fee := greatest(0, coalesce(nullif(c->>'fee', '')::numeric, 0)); total := total + cod_fee; end if;
  return jsonb_build_object('subtotal', subtotal, 'tierDiscount', tier_disc, 'tierLines', tier_lines, 'codeDiscount', code_disc,
    'autoDiscount', auto_disc, 'auto', case when auto is null then null else jsonb_build_object('id', auto->>'id', 'title', coalesce(auto->>'title', '')) end,
    'code', code, 'codeError', code_err, 'codeNote', code_note, 'shipping', ship, 'total', total, 'discount', tier_disc + auto_disc + code_disc,
    'autoShip', case when auto_ship is null then null else jsonb_build_object('id', auto_ship->>'id', 'title', coalesce(auto_ship->>'title', '')) end,
    'codFee', cod_fee,
    'cod', jsonb_build_object('ok', cod_ok, 'why', cod_why, 'fee', case when cod_ok then greatest(0, coalesce(nullif(c->>'fee', '')::numeric, 0)) else 0 end));
end $$;

-- ---------- Público: crear un pedido ----------
-- p_customer: { name, email, phone, department, city, address }   p_opts: { code, method, pay, notes, utm, channel }
create or replace function public.place_order(p_slug text, p_items jsonb, p_customer jsonb, p_opts jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  s public.shops; doc jsonb; lines jsonb; pr jsonb; l jsonb; st int; num int; oid text; ord jsonb; contact jsonb;
  pay text := coalesce(p_opts->>'pay', 'transferencia'); recent int; k text; used int; ad jsonb;
begin
  select * into s from public.shops where slug = lower(p_slug);
  if s.id is null then raise exception 'Tienda no encontrada'; end if;
  -- Datos del cliente.
  if length(btrim(coalesce(p_customer->>'name', ''))) not between 2 and 80 then raise exception 'Escribe tu nombre'; end if;
  if coalesce(p_customer->>'email', '') !~ '^\S+@\S+\.\S+$' and length(public.nx_phone(p_customer->>'phone')) < 10 then raise exception 'Escribe un correo o un celular válido'; end if;
  if length(coalesce(p_customer->>'address', '')) > 200 or length(coalesce(p_customer->>'city', '')) > 80 or length(coalesce(p_opts->>'notes', '')) > 500 then raise exception 'Algún dato es demasiado largo'; end if;
  if pay not in ('contraentrega', 'transferencia', 'whatsapp', 'wompi') then raise exception 'Método de pago no válido'; end if;
  if pay = 'wompi' and not public.nx_wompi_ready(s.id) then raise exception 'El pago en línea no está disponible en este momento. Elige otro método.'; end if;
  if not coalesce((p_opts->>'terms')::boolean, false) then raise exception 'Para comprar debes aceptar los términos y la política de datos'; end if;
  contact := jsonb_build_object('phone', p_customer->>'phone', 'email', p_customer->>'email');
  -- Anti-abuso: 3 pedidos por persona cada 10 min y 30 por tienda por minuto.
  select count(*) into recent from public.records r where r.shop_id = s.id and r.kind = 'orders' and r.created_at > now() - interval '10 minutes'
    and public.nx_same_person(r.data->'customer', contact);
  if recent >= 3 then raise exception 'Ya recibimos tus pedidos. Si necesitas otro, espera unos minutos.'; end if;
  select count(*) into recent from public.records r where r.shop_id = s.id and r.kind = 'orders' and r.created_at > now() - interval '1 minute';
  if recent >= 30 then raise exception 'La tienda está recibiendo muchos pedidos. Intenta en un minuto.'; end if;

  select data into doc from public.shop_admin where shop_id = s.id for share;
  lines := public.nx_lines(doc, p_items);
  pr := public.nx_price(s.id, doc, lines, jsonb_build_object('code', p_opts->>'code', 'department', p_customer->>'department', 'method', p_opts->>'method', 'contact', contact, 'pay', pay));
  if coalesce(p_opts->>'code', '') <> '' and pr->>'codeError' is not null then raise exception '%', pr->>'codeError'; end if;
  if pay = 'contraentrega' and not (pr->'cod'->>'ok')::boolean then raise exception '%', pr->'cod'->>'why'; end if;

  -- Stock: se bloquea la fila y se descuenta (dos clientes no pueden comprar la última unidad).
  for l in select value from jsonb_array_elements(lines) loop
    insert into public.inventory (shop_id, product_id, variant_id, stock)
      values (s.id, l->>'productId', coalesce(l->>'variantId', ''), greatest(0, (l->>'stock')::int)) on conflict do nothing;
    select i.stock into st from public.inventory i where i.shop_id = s.id and i.product_id = l->>'productId' and i.variant_id = coalesce(l->>'variantId', '') for update;
    if st < (l->>'qty')::int then
      raise exception 'Solo quedan % de «%»', st, l->>'title';
    end if;
    update public.inventory set stock = stock - (l->>'qty')::int where shop_id = s.id and product_id = l->>'productId' and variant_id = coalesce(l->>'variantId', '');
  end loop;
  -- Uso del código.
  if pr->'code' is not null and jsonb_typeof(pr->'code') = 'object' then
    k := upper(pr->'code'->>'code');
    insert into public.codes (shop_id, code, uses) values (s.id, k, coalesce((pr->'code'->>'uses')::int, 0) + 1)
      on conflict (shop_id, code) do update set uses = greatest(public.codes.uses, coalesce((pr->'code'->>'uses')::int, 0)) + 1
      returning uses into used;
    if coalesce(nullif(pr->'code'->>'limit', '')::int, 0) > 0 and used > (pr->'code'->>'limit')::int then raise exception 'Este código ya se usó'; end if;
  end if;
  -- Uso de la promoción automática (con el mismo control de límite).
  if pr->'auto' is not null and jsonb_typeof(pr->'auto') = 'object' and coalesce(pr->'auto'->>'id', '') <> '' then
    select value into ad from jsonb_array_elements(coalesce(doc->'discounts', '[]')) where value->>'id' = pr->'auto'->>'id' limit 1;
    insert into public.codes (shop_id, code, uses) values (s.id, 'AUTO:' || (pr->'auto'->>'id'), coalesce((ad->>'uses')::int, 0) + 1)
      on conflict (shop_id, code) do update set uses = greatest(public.codes.uses, coalesce((ad->>'uses')::int, 0)) + 1
      returning uses into used;
    if coalesce(nullif(ad->>'limit', '')::int, 0) > 0 and used > (ad->>'limit')::int then raise exception 'Esta promoción ya se agotó. Vuelve a cargar el carrito.'; end if;
  end if;

  update public.shops set order_seq = greatest(order_seq,
    coalesce((select max((r.data->>'number')::int) from public.records r where r.shop_id = s.id and r.kind = 'orders'), 0)) + 1
    where id = s.id returning order_seq into num;
  oid := 'o_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
  ord := jsonb_build_object(
    'id', oid, 'number', num, 'pending', true, 'customerId', null, 'token', substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    'customer', jsonb_build_object('name', btrim(p_customer->>'name'), 'email', lower(btrim(coalesce(p_customer->>'email', ''))), 'phone', coalesce(p_customer->>'phone', ''), 'city', coalesce(p_customer->>'city', '')),
    'items', (select jsonb_agg(jsonb_build_object('productId', value->>'productId', 'variantId', value->>'variantId', 'title', value->>'title', 'price', (value->>'price')::numeric,
              'qty', (value->>'qty')::int, 'image', value->>'image', 'tierOff', coalesce((pr->'tierLines'->>(value->>'key'))::numeric, 0))) from jsonb_array_elements(lines)),
    'subtotal', pr->'subtotal', 'shipping', pr->'shipping', 'discount', pr->'discount', 'tierDiscount', pr->'tierDiscount', 'autoDiscount', pr->'autoDiscount', 'autoId', pr->'auto'->>'id', 'autoTitle', coalesce(pr->'auto'->>'title', ''), 'codeDiscount', pr->'codeDiscount', 'total', pr->'total',
    'codFee', coalesce(pr->'codFee', '0'::jsonb), 'autoShipId', pr->'autoShip'->>'id', 'autoShipTitle', coalesce(pr->'autoShip'->>'title', ''),
    'payment', 'pendiente', 'fulfillment', 'sin preparar', 'channel', case when pay = 'whatsapp' then 'WhatsApp' else 'Tienda online' end,
    'createdAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'department', p_customer->>'department', 'city', p_customer->>'city', 'address', p_customer->>'address', 'method', coalesce(p_opts->>'method', 'envio'),
    'paymentMethod', pay, 'codStatus', case when pay = 'contraentrega' then 'por-confirmar' else null end,
    'code', coalesce(pr->'code'->>'code', ''), 'notes', coalesce(p_opts->>'notes', ''), 'utm', p_opts->'utm',
    'consent', jsonb_build_object('terms', true, 'termsVersion', left(coalesce(p_opts->>'termsVersion', ''), 20), 'marketingWa', coalesce((p_customer->>'whatsappOk')::boolean, false), 'marketingEmail', coalesce((p_customer->>'marketing')::boolean, false),
      'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')));
  insert into public.records (shop_id, kind, id, data) values (s.id, 'orders', oid, ord);
  return jsonb_build_object('id', oid, 'number', num, 'token', ord->>'token', 'total', pr->'total', 'subtotal', pr->'subtotal', 'shipping', pr->'shipping', 'discount', pr->'discount');
end $$;

-- Las dos funciones nuevas son de uso interno: nadie de afuera necesita llamarlas.
revoke execute on function public.nx_class(jsonb), public.nx_combines(jsonb, jsonb) from public, anon;
grant execute on function public.nx_class(jsonb), public.nx_combines(jsonb, jsonb) to authenticated;

commit;
