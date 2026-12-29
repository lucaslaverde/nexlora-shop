-- Nexlora Shop · 28 de diciembre de 2026 · El cotizador 3D calcula en el servidor
-- Función nueva, solo de lectura. Misma cuenta que quoteEstimate (src/commerce/print3d.js): si cambias una, cambia la otra.
-- Así los costos y el margen (shop_admin) no salen a la tienda pública: solo sale el precio aproximado.
create or replace function public.quote_3d(p_slug text, p_q jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  c jsonb; pr jsonb; q jsonb := coalesce(p_q, '{}');
  h float8; w float8; qty float8; fill float8; k float8; dens float8; mat text; speed text := q->>'speed';
  vol float8; grams float8; hours float8; cost float8; unit float8; total float8; margin float8; h1 float8;
begin
  select a.data->'settings'->'print3d' into c from public.shop_admin a join public.shops s on s.id = a.shop_id where s.slug = lower(p_slug);
  if not found then raise exception 'Tienda no encontrada'; end if;
  if c is null or jsonb_typeof(c) <> 'object' then c := '{}'; end if; -- sin ajustes de taller: los valores de fábrica
  c := '{"watts":150,"kwh":900,"wearHour":600,"failPct":10,"laborMin":5000,"margin":60,"minOrder":15000,"gramsPerHour":12}'::jsonb || jsonb_strip_nulls(c);
  pr := '{"PLA":85000,"PLA seda":110000,"PETG":95000,"TPU":140000}'::jsonb || coalesce(jsonb_strip_nulls(c->'prices'), '{}');
  h := least(60, greatest(1, coalesce(nullif(public.nx_num3d(q->'height'), 0), 10)));
  w := least(60, greatest(1, coalesce(nullif(public.nx_num3d(q->'width'), 0), h * 0.6)));
  fill := case q->>'shape' when 'compacta' then 0.5 when 'hueca' then 0 else 0.35 end;
  k := case q->>'infill' when 'ligero' then 0.10 when 'resistente' then 0.35 else 0.15 end;
  mat := case when q->>'material' in ('PLA', 'PLA seda', 'PETG', 'TPU') then q->>'material' else 'PLA' end;
  dens := case mat when 'PETG' then 1.27 when 'TPU' then 1.21 else 1.24 end;
  if fill = 0 then grams := (pi() * w * h + pi() * w * w / 4) * 0.1 * dens;
  else vol := h * w * w * fill; grams := 6 * power(vol, 2::float8 / 3) * 0.12 * dens + vol * k * dens; end if;
  grams := greatest(3, floor(grams + 0.5));
  hours := grams / greatest(0.1, public.nx_num3d(c->'gramsPerHour'));
  cost := floor(grams * (1 + public.nx_num3d(c->'failPct') / 100) * public.nx_num3d(pr->mat) / 1000
    + hours * public.nx_num3d(c->'watts') / 1000 * public.nx_num3d(c->'kwh') + hours * public.nx_num3d(c->'wearHour') + public.nx_num3d(c->'laborMin') + 0.5);
  h1 := floor(hours * 10 + 0.5) / 10;
  qty := least(500, greatest(1, floor(coalesce(nullif(public.nx_num3d(q->'qty'), 0), 1) + 0.5)));
  margin := least(90, greatest(0, public.nx_num3d(c->'margin')));
  unit := greatest(public.nx_num3d(c->'minOrder'), ceil(cost / (1 - margin / 100) / 1000) * 1000 - 100)
    * case when qty >= 50 then 0.75 when qty >= 20 then 0.82 when qty >= 10 then 0.88 when qty >= 5 then 0.94 else 1 end
    * case when speed = 'express' then 1.3 else 1 end;
  total := unit * qty;
  return jsonb_build_object('grams', grams, 'hours', h1, 'unit', floor(unit / 1000 + 0.5) * 1000,
    'low', floor(total * 0.85 / 1000 + 0.5) * 1000, 'high', floor(total * 1.2 / 1000 + 0.5) * 1000, 'qty', qty, 'material', mat,
    'days', greatest(case when speed = 'express' then 2 else 5 end, ceil(h1 * qty / case when speed = 'express' then 22 else 16 end) + 1));
end $$;

-- Número de un json (número o texto con número); lo demás es 0.
create or replace function public.nx_num3d(v jsonb) returns float8
language sql immutable set search_path = public as $$
  select case when v #>> '{}' ~ '^\s*-?[0-9]{1,12}(\.[0-9]{1,12})?\s*$' then (v #>> '{}')::float8 else 0 end
$$;
revoke execute on function public.nx_num3d(jsonb), public.quote_3d(text, jsonb) from public, anon, authenticated;
grant execute on function public.quote_3d(text, jsonb) to anon, authenticated;
