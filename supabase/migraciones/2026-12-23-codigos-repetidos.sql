-- 23/12/2026 · Un mismo descuento no se aplica dos veces aunque se escriba con otro texto (recorte a 40 antes de quitar repetidos + id ya visto).
create or replace function public.nx_price(p_shop uuid, doc jsonb, lines jsonb, opts jsonb) returns jsonb
language plpgsql stable set search_path = public as $$
declare
  subtotal numeric := 0; autos jsonb := '[]'; sset jsonb := '[]'; d jsonb; x jsonb; r jsonb; v jsonb; vs jsonb; i int := 0; solo numeric;
  k text; err text; code_errors jsonb := '{}'; first_err text; codes text[] := '{}'; ship_code jsonb; ncodes int := 0; miss int;
  clash jsonb; clash_code jsonb; rest jsonb; seen text[] := '{}';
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
    select u, min(o) o from (select left(upper(btrim(t)), 40) u, o from (
      select value t, o from jsonb_array_elements_text(case when jsonb_typeof(opts->'codes') = 'array' then opts->'codes' else '[]' end) with ordinality a(value, o)
      union all select t, 1000 + o from unnest(string_to_array(left(coalesce(opts->>'code', ''), 1000), ',')) with ordinality b(t, o)) z) y
    where u <> '' group by u) w;
  -- Tope de códigos revisados por intento (válidos o no) y de largo: no sirve para adivinar códigos en masa.
  codes := codes[1:10]; -- (ya recortados a 40 antes de quitar repetidos, igual que la tienda)
  foreach k in array codes loop
    d := public.nx_find_code(p_shop, doc, k);
    err := public.nx_code_error(doc, d, subtotal, opts->'contact');
    -- Dos textos que llevan al mismo descuento cuentan una sola vez.
    if err is null and d->>'id' = any(seen) then err := 'Este descuento ya está aplicado'; end if;
    if d is not null then seen := seen || (d->>'id'); end if;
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
