-- Descuentos con las reglas de Shopify (23-dic-2026): varios códigos (5 + 1 de envío), varias promociones automáticas,
-- el mejor descuento por artículo, pedidos sobre lo rebajado, fijo por artículo y 2x1 con tope por pedido.
-- Gemelo de priceCart() en src/commerce/pricing.js (paridad probada en pruebas/dbtest.mjs). Deshacer: 2026-12-23-descuentos-shopify-deshacer.sql
begin;
create or replace function public.nx_combos(d jsonb) returns jsonb
language sql immutable as $$
  select case when jsonb_typeof(d->'combinesWith') = 'object' then d->'combinesWith'
    when d->>'type' = 'escalonado' then case when coalesce((d->>'combinable')::boolean, false)
      then '{"producto":true,"pedido":true,"envio":true}'::jsonb else '{"producto":false,"pedido":false,"envio":true}'::jsonb end
    else null end;
$$;

create or replace function public.nx_okwith(a jsonb, b jsonb) returns boolean
language sql immutable as $$
  select public.nx_combos(a) is null or coalesce((public.nx_combos(a)->>public.nx_class(b))::boolean, false);
$$;

create or replace function public.nx_combines(a jsonb, b jsonb) returns boolean
language sql immutable as $$
  select a is null or b is null or jsonb_typeof(a) <> 'object' or jsonb_typeof(b) <> 'object' or (public.nx_okwith(a, b) and public.nx_okwith(b, a));
$$;

create or replace function public.nx_combines_all(d jsonb, s jsonb) returns boolean
language sql immutable as $$
  select not exists (select 1 from jsonb_array_elements(s) x where (x.value->>'_i') is distinct from (d->>'_i') and not (public.nx_okwith(d, x.value) and public.nx_okwith(x.value, d)));
$$;

create or replace function public.nx_need(d jsonb) returns int
language sql immutable as $$
  select greatest(coalesce(nullif(d->>'minQty', '')::int, 0), case when d->>'type' = 'bxgy'
    then coalesce(nullif(nullif(d->>'buyQty', ''), '0')::int, 1) + coalesce(nullif(nullif(d->>'getQty', ''), '0')::int, 1) else 0 end);
$$;

create or replace function public.nx_prod_offs(d jsonb, lines jsonb) returns jsonb
language plpgsql immutable as $$
declare offs jsonb := '{}'; units int := 0; need int := public.nx_need(d); base numeric := 0; t jsonb; l jsonb;
  total numeric; lft numeric; v numeric; n int; i int := 0; buy_n int; get_n int; free_n int; mx int; minsub numeric := coalesce(nullif(d->>'minSubtotal', '')::numeric, 0);
begin
  if d->>'type' = 'escalonado' then
    select coalesce(sum((value->>'qty')::int), 0) into units from jsonb_array_elements(lines) where coalesce(d->'collections', '[]') ? (value->>'collection');
    if units > 0 then
      select value into t from jsonb_array_elements(coalesce(d->'tiers', '[]')) where (value->>'qty')::int <= units order by (value->>'qty')::int desc limit 1;
      if t is not null then
        for l in select value from jsonb_array_elements(lines) where coalesce(d->'collections', '[]') ? (value->>'collection') loop
          offs := offs || jsonb_build_object(l->>'key', round((l->>'price')::numeric * (l->>'qty')::int * (t->>'pct')::numeric / 100));
        end loop;
      end if;
    end if;
    return jsonb_build_object('offs', offs, 'units', units, 'need', 0, 'short', false);
  end if;
  select coalesce(sum((value->>'qty')::int), 0), coalesce(sum((value->>'price')::numeric * (value->>'qty')::int), 0), count(*)
    into units, base, n from jsonb_array_elements(lines) where public.nx_line_in(d, value);
  if units < need or units = 0 or base < minsub then
    return jsonb_build_object('offs', offs, 'units', units, 'need', need, 'short', base < minsub);
  end if;
  if d->>'type' = 'porcentaje' then
    for l in select value from jsonb_array_elements(lines) where public.nx_line_in(d, value) loop
      offs := offs || jsonb_build_object(l->>'key', round((l->>'price')::numeric * (l->>'qty')::int * (d->>'value')::numeric / 100));
    end loop;
  elsif d->>'type' = 'fijo' then
    if coalesce((d->>'perItem')::boolean, false) then
      for l in select value from jsonb_array_elements(lines) where public.nx_line_in(d, value) loop
        offs := offs || jsonb_build_object(l->>'key', least((l->>'price')::numeric, coalesce(nullif(d->>'value', '')::numeric, 0)) * (l->>'qty')::int);
      end loop;
    else
      total := least(base, coalesce(nullif(d->>'value', '')::numeric, 0)); lft := total;
      for l in select value from jsonb_array_elements(lines) with ordinality x(value, o) where public.nx_line_in(d, value) order by o loop
        i := i + 1;
        v := case when i = n then lft else round(total * (l->>'price')::numeric * (l->>'qty')::int / base) end;
        offs := offs || jsonb_build_object(l->>'key', v); lft := lft - v;
      end loop;
    end if;
  elsif d->>'type' = 'bxgy' then
    buy_n := coalesce(nullif(nullif(d->>'buyQty', ''), '0')::int, 1); get_n := coalesce(nullif(nullif(d->>'getQty', ''), '0')::int, 1);
    free_n := (units / (buy_n + get_n)) * get_n;
    mx := coalesce(nullif(d->>'maxUses', '')::int, 0);
    if mx > 0 then free_n := least(free_n, mx * get_n); end if;
    select coalesce(jsonb_object_agg(k, round(s * coalesce(nullif(d->>'value', '')::numeric, 100) / 100)), '{}') into offs from (
      select k, sum(pr) s from (
        select x.value->>'key' k, (x.value->>'price')::numeric pr from jsonb_array_elements(lines) with ordinality x(value, o), generate_series(1, (x.value->>'qty')::int)
        where public.nx_line_in(d, x.value) order by (x.value->>'price')::numeric, x.o limit free_n) u group by k) g;
  end if;
  return jsonb_build_object('offs', offs, 'units', units, 'need', need, 'short', false);
end $$;

create or replace function public.nx_value(s jsonb, lines jsonb, subtotal numeric) returns jsonb
language plpgsql immutable as $$
declare d jsonb; r jsonb; l jsonb; line_off jsonb := '{}'; line_win jsonb := '{}'; amounts jsonb := '{}'; k text; v numeric; product numeric := 0;
  base numeric; lft numeric; units int;
begin
  for d in select value from jsonb_array_elements(s) loop amounts := amounts || jsonb_build_object(d->>'_i', 0); end loop;
  for d in select value from jsonb_array_elements(s) with ordinality x(value, o) where public.nx_class(value) = 'producto' order by o loop
    r := public.nx_prod_offs(d, lines);
    for l in select value from jsonb_array_elements(lines) loop
      k := l->>'key';
      v := least((l->>'price')::numeric * (l->>'qty')::int, coalesce((r->'offs'->>k)::numeric, 0));
      if v > coalesce((line_off->>k)::numeric, 0) then line_off := line_off || jsonb_build_object(k, v); line_win := line_win || jsonb_build_object(k, d->>'_i'); end if;
    end loop;
  end loop;
  for k, v in select key, value::numeric from jsonb_each_text(line_off) loop
    product := product + v;
    amounts := amounts || jsonb_build_object(line_win->>k, (amounts->>(line_win->>k))::numeric + v);
  end loop;
  base := subtotal - product; lft := base;
  select coalesce(sum((value->>'qty')::int), 0) into units from jsonb_array_elements(lines);
  for d in select value from jsonb_array_elements(s) with ordinality x(value, o)
      where public.nx_class(value) = 'pedido' and units >= public.nx_need(value) and subtotal >= coalesce(nullif(value->>'minSubtotal', '')::numeric, 0)
      order by case when value->>'type' = 'porcentaje' then 0 else 1 end, o loop
    v := case when d->>'type' = 'porcentaje' then round(base * (d->>'value')::numeric / 100) else coalesce(nullif(d->>'value', '')::numeric, 0) end;
    v := greatest(0, least(v, lft)); lft := lft - v;
    amounts := amounts || jsonb_build_object(d->>'_i', v);
  end loop;
  return jsonb_build_object('total', subtotal - lft, 'product', product, 'lineOff', line_off, 'lineWin', line_win, 'amounts', amounts);
end $$;

create or replace function public.nx_price(p_shop uuid, doc jsonb, lines jsonb, opts jsonb) returns jsonb
language plpgsql stable set search_path = public as $$
declare
  subtotal numeric := 0; autos jsonb := '[]'; sset jsonb := '[]'; d jsonb; x jsonb; r jsonb; v jsonb; vs jsonb; i int := 0; solo numeric;
  k text; err text; code_errors jsonb := '{}'; first_err text; codes text[] := '{}'; ship_code jsonb; ncodes int := 0; miss int;
  clash jsonb; clash_code jsonb; rest jsonb;
  tier_lines jsonb := '{}'; tier_disc numeric := 0; auto_disc numeric := 0; code_disc numeric := 0; auto jsonb; okcodes jsonb := '[]'; autos_out jsonb := '[]';
  sh jsonb; zone jsonb; rr jsonb; ship numeric := 0; after numeric; total numeric; free_ship boolean := false; code_note text := '';
  c jsonb; cod_ok boolean := true; cod_why text; dep text := coalesce(opts->>'department', '');
  auto_ship jsonb; cod_fee numeric := 0;
begin
  select coalesce(sum((value->>'price')::numeric * (value->>'qty')::int), 0) into subtotal from jsonb_array_elements(lines);
  -- 1) Automáticos: escalonados y promociones vivas, del que más ahorra al que menos.
  for d in select value from jsonb_array_elements(coalesce(doc->'discounts', '[]')) with ordinality x(value, o)
      where (value->>'type' = 'escalonado' or (coalesce((value->>'auto')::boolean, false) and value->>'type' in ('porcentaje', 'fijo', 'bxgy'))) and public.nx_live(value, now())
      order by case when value->>'type' = 'escalonado' then 0 else 1 end, o loop
    if d->>'type' <> 'escalonado' and coalesce(nullif(d->>'limit', '')::int, 0) > 0 and greatest(coalesce((d->>'uses')::int, 0),
         coalesce((select cc.uses from public.codes cc where cc.shop_id = p_shop and cc.code = 'AUTO:' || (d->>'id')), 0)) >= (d->>'limit')::int then continue; end if;
    i := i + 1; d := d || jsonb_build_object('_i', i, '_auto', true);
    autos := autos || jsonb_build_array(d || jsonb_build_object('_solo', (public.nx_value(jsonb_build_array(d), lines, subtotal)->>'total')::numeric));
  end loop;
  for d in select value from jsonb_array_elements(autos) with ordinality x(value, o) order by (value->>'_solo')::numeric desc, o loop
    if (d->>'_solo')::numeric > 0 and public.nx_combines_all(d, sset) then sset := sset || jsonb_build_array(d - '_solo'); end if;
  end loop;
  -- 2) Códigos, en el orden en que se escribieron.
  select coalesce(array_agg(u order by o), '{}') into codes from (
    select u, min(o) o from (select upper(btrim(t)) u, o from (
      select value t, o from jsonb_array_elements_text(case when jsonb_typeof(opts->'codes') = 'array' then opts->'codes' else '[]' end) with ordinality a(value, o)
      union all select t, 1000 + o from unnest(string_to_array(left(coalesce(opts->>'code', ''), 1000), ',')) with ordinality b(t, o)) z) y
    where u <> '' group by u) w;
  -- Tope de códigos revisados por intento (válidos o no) y de largo: no sirve para adivinar códigos en masa.
  codes := (select coalesce(array_agg(left(q.cx, 40) order by q.co), '{}') from unnest(codes[1:10]) with ordinality q(cx, co));
  foreach k in array codes loop
    d := public.nx_find_code(p_shop, doc, k);
    err := public.nx_code_error(doc, d, subtotal, opts->'contact');
    if err is null and coalesce((d->>'once')::boolean, false) and p_shop is not null and opts->'contact' is not null
       and exists (select 1 from public.records o where o.shop_id = p_shop and o.kind = 'orders' and coalesce(o.data->>'payment', '') <> 'cancelado'
                   and (upper(d->>'code') = any(string_to_array(upper(coalesce(o.data->>'code', '')), ',')) or coalesce(o.data->'codes', '[]') ? upper(d->>'code'))
                   and public.nx_same_person(o.data->'customer', opts->'contact')) then
      err := 'Ya usaste este código';
    end if;
    if err is null and d->>'type' <> 'envio' then ncodes := ncodes + 1; if ncodes > 5 then err := 'Puedes usar máximo 5 códigos de descuento'; end if; end if;
    if err is null and d->>'type' = 'envio' and ship_code is not null then err := 'Solo se puede usar un código de envío gratis'; end if;
    if err is null and d->>'type' <> 'envio' then
      if public.nx_class(d) = 'producto' then r := public.nx_prod_offs(d, lines);
      else select jsonb_build_object('units', coalesce(sum((value->>'qty')::int), 0), 'need', public.nx_need(d), 'short', false) into r from jsonb_array_elements(lines); end if;
      if (r->>'units')::int < (r->>'need')::int then
        miss := (r->>'need')::int - (r->>'units')::int;
        err := 'Te faltan ' || miss || ' producto' || case when miss = 1 then '' else 's' end || ' para usar este código';
      elsif public.nx_class(d) = 'producto' and (r->>'short')::boolean then
        err := 'Mínimo de compra ' || public.nx_money((d->>'minSubtotal')::numeric) || ' en los productos de la promoción';
      end if;
    end if;
    if err is null then
      i := i + 1; d := d || jsonb_build_object('_i', i, '_code', k);
      select coalesce(jsonb_agg(value order by o), '[]') into clash from jsonb_array_elements(sset) with ordinality x(value, o) where not (public.nx_okwith(d, value) and public.nx_okwith(value, d));
      if d->>'type' <> 'envio' then
        if jsonb_array_length(clash) > 0 then
          select value into clash_code from jsonb_array_elements(clash) where not coalesce((value->>'_auto')::boolean, false) limit 1;
          select coalesce(jsonb_agg(value order by o), '[]') into rest from jsonb_array_elements(sset) with ordinality x(value, o) where not (clash @> jsonb_build_array(value));
          if clash_code is null and (public.nx_value(rest || jsonb_build_array(d), lines, subtotal)->>'total')::numeric > (public.nx_value(sset, lines, subtotal)->>'total')::numeric then
            sset := rest || jsonb_build_array(d);
          elsif clash_code is not null then err := 'Este código no se combina con ' || (clash_code->>'code') || '.';
          else err := 'Este código no se combina con «' || coalesce(nullif(clash->0->>'title', ''), clash->0->>'code') || '», que ya está aplicada.'; end if;
          clash_code := null;
        else sset := sset || jsonb_build_array(d); end if;
      else
        if jsonb_array_length(clash) > 0 then err := 'Ya tienes una mejor combinación: este código no se combina con «' || coalesce(nullif(clash->0->>'title', ''), clash->0->>'code') || '».';
        else ship_code := d; end if;
      end if;
    end if;
    if err is not null then code_errors := code_errors || jsonb_build_object(k, err); if first_err is null then first_err := err; end if; end if;
  end loop;
  -- El envío gratis se revisa al final contra todo lo puesto: si no se combina, gana el de producto o pedido.
  if ship_code is not null and not public.nx_combines_all(ship_code, sset) then
    select value into clash from jsonb_array_elements(sset) x where not (public.nx_okwith(ship_code, x.value) and public.nx_okwith(x.value, ship_code)) limit 1;
    code_errors := code_errors || jsonb_build_object(ship_code->>'_code', 'Ya tienes una mejor combinación: este código no se combina con «' || coalesce(nullif(clash->>'title', ''), clash->>'code') || '».');
    ship_code := null;
    select e into first_err from unnest(codes) with ordinality u(k, o), lateral (select code_errors->>u.k e) z where e is not null order by o limit 1;
  end if;
  -- Valor final y reparto.
  vs := public.nx_value(sset, lines, subtotal);
  select coalesce(jsonb_object_agg(key, (vs->'lineOff'->>key)::numeric), '{}') into tier_lines from jsonb_each_text(vs->'lineWin') w
    where exists (select 1 from jsonb_array_elements(sset) x where x.value->>'_i' = w.value and x.value->>'type' = 'escalonado');
  for d in select value from jsonb_array_elements(sset) loop
    if d->>'type' = 'escalonado' then tier_disc := tier_disc + (vs->'amounts'->>(d->>'_i'))::numeric;
    elsif coalesce((d->>'_auto')::boolean, false) then auto_disc := auto_disc + (vs->'amounts'->>(d->>'_i'))::numeric;
      autos_out := autos_out || jsonb_build_array(jsonb_build_object('id', d->>'id', 'title', coalesce(d->>'title', ''), 'amount', (vs->'amounts'->>(d->>'_i'))::numeric));
    else code_disc := code_disc + (vs->'amounts'->>(d->>'_i'))::numeric; okcodes := okcodes || jsonb_build_array(d - '_i' - '_code' - '_auto');
      if (vs->'amounts'->>(d->>'_i'))::numeric = 0 then code_note := 'Este código no aplica a productos que ya tienen un descuento mejor.'; end if;
    end if;
  end loop;
  select value into auto from jsonb_array_elements(sset) with ordinality x(value, o)
    where coalesce((value->>'_auto')::boolean, false) and value->>'type' <> 'escalonado' and (vs->'amounts'->>(value->>'_i'))::numeric > 0
    order by (vs->'amounts'->>(value->>'_i'))::numeric desc, o limit 1;
  if ship_code is not null then okcodes := okcodes || jsonb_build_array(ship_code - '_i' - '_code' - '_auto'); free_ship := true; end if;
  after := subtotal - (vs->>'total')::numeric;
  -- 3) Envío gratis automático que se combine con todo lo puesto.
  if not free_ship and coalesce(opts->>'method', 'envio') <> 'recoger' then
    select value into auto_ship from jsonb_array_elements(coalesce(doc->'discounts', '[]'))
      where coalesce((value->>'auto')::boolean, false) and value->>'type' = 'envio' and public.nx_live(value, now())
        and after >= coalesce(nullif(value->>'minSubtotal', '')::numeric, 0)
        and not (coalesce(nullif(value->>'limit', '')::int, 0) > 0 and coalesce((value->>'uses')::int, 0) >= (value->>'limit')::int)
        and (jsonb_typeof(value->'shipDepartments') is distinct from 'array' or jsonb_array_length(value->'shipDepartments') = 0 or value->'shipDepartments' ? dep)
        and public.nx_combines_all(value, sset)
      limit 1;
    if auto_ship is not null then free_ship := true; end if;
  end if;
  -- 4) Envío por departamento.
  sh := doc->'settings'->'shipping';
  if sh is null or jsonb_typeof(sh) <> 'object' then
    rr := doc->'settings'->'shippingRates'->0;
    ship := case when rr is null then 0 when coalesce(nullif(rr->>'freeFrom', '')::numeric, 0) > 0 and after >= (rr->>'freeFrom')::numeric then 0 else coalesce((rr->>'price')::numeric, 0) end;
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
  if cod_ok and opts->>'pay' = 'contraentrega' then cod_fee := greatest(0, coalesce(nullif(c->>'fee', '')::numeric, 0)); total := total + cod_fee; end if;
  return jsonb_build_object('subtotal', subtotal, 'tierDiscount', tier_disc, 'tierLines', tier_lines, 'codeDiscount', code_disc,
    'autoDiscount', auto_disc, 'auto', case when auto is null then null else jsonb_build_object('id', auto->>'id', 'title', coalesce(auto->>'title', '')) end,
    'autos', autos_out, 'code', okcodes->0, 'codes', okcodes, 'codeErrors', code_errors,
    'codeError', first_err, 'codeNote', code_note, 'shipping', ship, 'total', total, 'discount', tier_disc + auto_disc + code_disc,
    'autoShip', case when auto_ship is null then null else jsonb_build_object('id', auto_ship->>'id', 'title', coalesce(auto_ship->>'title', '')) end,
    'codFee', cod_fee,
    'cod', jsonb_build_object('ok', cod_ok, 'why', cod_why, 'fee', case when cod_ok then greatest(0, coalesce(nullif(c->>'fee', '')::numeric, 0)) else 0 end));
end $$;

create or replace function public.quote_cart(p_slug text, p_items jsonb, p_opts jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.shops; doc jsonb; lines jsonb; pr jsonb;
begin
  select * into s from public.shops where slug = lower(p_slug);
  if s.id is null then raise exception 'Tienda no encontrada'; end if;
  select data into doc from public.shop_admin where shop_id = s.id;
  lines := public.nx_lines(doc, p_items);
  pr := public.nx_price(s.id, doc, lines, p_opts);
  -- Al público solo van los nombres de los códigos aplicados, no su configuración.
  return (pr - 'code' - 'codes' - 'tierLines') || jsonb_build_object('codes', (select coalesce(jsonb_agg(upper(value->>'code')), '[]') from jsonb_array_elements(coalesce(pr->'codes', '[]'))));
end $$;

create or replace function public.place_order(p_slug text, p_items jsonb, p_customer jsonb, p_opts jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  s public.shops; doc jsonb; lines jsonb; pr jsonb; l jsonb; st int; num int; oid text; ord jsonb; contact jsonb;
  pay text := coalesce(p_opts->>'pay', 'transferencia'); recent int; k text; used int; ad jsonb; cd jsonb;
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
  pr := public.nx_price(s.id, doc, lines, jsonb_build_object('code', p_opts->>'code', 'codes', p_opts->'codes', 'department', p_customer->>'department', 'method', p_opts->>'method', 'contact', contact, 'pay', pay));
  if pr->>'codeError' is not null then raise exception '%', pr->>'codeError'; end if;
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
  -- Uso de cada código (con su límite).
  for cd in select value from jsonb_array_elements(coalesce(pr->'codes', '[]')) loop
    k := upper(cd->>'code');
    insert into public.codes (shop_id, code, uses) values (s.id, k, coalesce((cd->>'uses')::int, 0) + 1)
      on conflict (shop_id, code) do update set uses = greatest(public.codes.uses, coalesce((cd->>'uses')::int, 0)) + 1
      returning uses into used;
    if coalesce(nullif(cd->>'limit', '')::int, 0) > 0 and used > (cd->>'limit')::int then raise exception 'Este código ya se usó'; end if;
  end loop;
  -- Uso de cada promoción automática (con el mismo control de límite).
  for cd in select value from jsonb_array_elements(coalesce(pr->'autos', '[]')) where coalesce(value->>'id', '') <> '' loop
    select value into ad from jsonb_array_elements(coalesce(doc->'discounts', '[]')) where value->>'id' = cd->>'id' limit 1;
    insert into public.codes (shop_id, code, uses) values (s.id, 'AUTO:' || (cd->>'id'), coalesce((ad->>'uses')::int, 0) + 1)
      on conflict (shop_id, code) do update set uses = greatest(public.codes.uses, coalesce((ad->>'uses')::int, 0)) + 1
      returning uses into used;
    if coalesce(nullif(ad->>'limit', '')::int, 0) > 0 and used > (ad->>'limit')::int then raise exception 'Esta promoción ya se agotó. Vuelve a cargar el carrito.'; end if;
  end loop;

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
    'code', coalesce((select string_agg(upper(value->>'code'), ',') from jsonb_array_elements(coalesce(pr->'codes', '[]'))), ''), 'codes', (select coalesce(jsonb_agg(upper(value->>'code')), '[]') from jsonb_array_elements(coalesce(pr->'codes', '[]'))), 'autos', coalesce(pr->'autos', '[]'), 'notes', coalesce(p_opts->>'notes', ''), 'utm', p_opts->'utm',
    'consent', jsonb_build_object('terms', true, 'termsVersion', left(coalesce(p_opts->>'termsVersion', ''), 20), 'marketingWa', coalesce((p_customer->>'whatsappOk')::boolean, false), 'marketingEmail', coalesce((p_customer->>'marketing')::boolean, false),
      'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')));
  insert into public.records (shop_id, kind, id, data) values (s.id, 'orders', oid, ord);
  return jsonb_build_object('id', oid, 'number', num, 'token', ord->>'token', 'total', pr->'total', 'subtotal', pr->'subtotal', 'shipping', pr->'shipping', 'discount', pr->'discount');
end $$;

revoke execute on function public.nx_combos(jsonb), public.nx_okwith(jsonb, jsonb), public.nx_combines_all(jsonb, jsonb), public.nx_need(jsonb), public.nx_prod_offs(jsonb, jsonb), public.nx_value(jsonb, jsonb, numeric) from public, anon;
revoke execute on function public.nx_price(uuid, jsonb, jsonb, jsonb), public.nx_combines(jsonb, jsonb) from public, anon;
commit;
