-- Nexlora Shop · 22 de diciembre de 2026
-- Ruleta: el servidor decide el premio (por el correo, como el navegador) y rechaza premios con peso 0.
-- Solo cambia claim_prize y agrega nx_pick_prize. No toca tablas ni datos.
create or replace function public.nx_pick_prize(p_prizes jsonb, p_key text) returns jsonb
language plpgsql immutable set search_path = public as $$
declare h bigint := 2166136261; k text := lower(btrim(coalesce(p_key, ''))); i int; total float8; r float8; p jsonb; last jsonb;
begin
  for i in 1 .. length(k) loop h := ((h # ascii(substr(k, i, 1))::bigint) * 16777619) % 4294967296; end loop;
  select coalesce(sum(greatest(0, coalesce((value->>'weight')::float8, 0))), 0) into total from jsonb_array_elements(coalesce(p_prizes, '[]'));
  r := h::float8 / 4294967296 * total;
  for p in select value from jsonb_array_elements(coalesce(p_prizes, '[]')) loop
    r := r - greatest(0, coalesce((p->>'weight')::float8, 0)); last := p;
    if r < 0 then return p; end if;
  end loop;
  return last;
end $$;

create or replace function public.claim_prize(p_slug text, p_game text, p_prize text, p_contact jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare s public.shops; doc jsonb; g jsonb; pz jsonb; key text; prev jsonb; v_code text; letters text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; n int;
begin
  select * into s from public.shops where slug = lower(p_slug);
  if s.id is null then raise exception 'Tienda no encontrada'; end if;
  key := case when length(public.nx_phone(p_contact->>'phone')) >= 10 then public.nx_phone(p_contact->>'phone')
              when coalesce(p_contact->>'email', '') ~ '^\S+@\S+\.\S+$' then lower(btrim(p_contact->>'email')) end;
  if key is null then raise exception 'Escribe un WhatsApp (10 dígitos) o un correo válido.'; end if;
  select data into doc from public.shop_admin where shop_id = s.id;
  select value into g from jsonb_array_elements(coalesce(doc->'games', '[]')) where value->>'id' = p_game and coalesce((value->>'active')::boolean, false) limit 1;
  if g is null then raise exception 'Este juego ya terminó'; end if;
  if g->>'type' = 'ruleta' and g->>'ask' in ('antes', 'before') then
    -- Ruleta con datos antes de girar: el premio sale del correo, no de lo que diga el navegador.
    pz := public.nx_pick_prize(g->'prizes', coalesce(nullif(p_contact->>'email', ''), key));
  else
    select value into pz from jsonb_array_elements(g->'prizes') where value->>'id' = p_prize limit 1;
    -- Un premio con peso 0 nunca sale al jugar: si llega, alguien lo pidió a mano.
    if pz is not null and pz->>'kind' <> 'nada' and coalesce((pz->>'weight')::numeric, 0) <= 0 then pz := null; end if;
  end if;
  if pz is null then raise exception 'Premio no válido'; end if;
  -- Ya jugó: se le devuelve el mismo código.
  select c.data into prev from public.codes c where c.shop_id = s.id and c.data->>'origin' = 'juego:' || p_game and c.data->>'contactKey' = key limit 1;
  if prev is not null then return jsonb_build_object('code', prev->>'code', 'again', true, 'prize', pz->>'id'); end if;
  select count(*) into n from public.records where shop_id = s.id and kind = 'inbox' and created_at > now() - interval '1 hour' and data->>'type' = 'juego';
  if n >= 300 then raise exception 'Intenta más tarde'; end if;
  if pz->>'kind' in ('porcentaje', 'fijo', 'envio') then
    loop
      v_code := 'GANA-' || (select string_agg(substr(letters, 1 + floor(random() * length(letters))::int, 1), '') from generate_series(1, 5));
      exit when not exists (select 1 from public.codes c where c.shop_id = s.id and c.code = v_code);
    end loop;
    insert into public.codes (shop_id, code, data) values (s.id, v_code, jsonb_build_object('id', 'd_' || lower(v_code), 'code', v_code, 'type', pz->>'kind', 'value', coalesce((pz->>'value')::numeric, 0),
      'minSubtotal', coalesce((g->>'minSubtotal')::numeric, 0), 'uses', 0, 'limit', 1, 'active', true, 'personal', true, 'contactKey', key,
      'endsAt', to_char((now() + make_interval(days => coalesce((g->>'codeDays')::int, 7))) at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'origin', 'juego:' || p_game, 'createdAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')));
  end if;
  insert into public.records (shop_id, kind, id, data) values (s.id, 'inbox', 'in_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
    jsonb_build_object('type', 'juego', 'game', p_game, 'prize', pz->>'id', 'code', v_code, 'contact', jsonb_build_object('name', left(coalesce(p_contact->>'name', ''), 80),
      'email', case when key like '%@%' then key else '' end, 'phone', case when key like '%@%' then '' else key end, 'marketing', coalesce((p_contact->>'marketing')::boolean, false)),
      'answer', left(coalesce(p_contact->>'answer', ''), 80), 'tag', left(coalesce(p_contact->>'tag', ''), 40), 'at', now()));
  return jsonb_build_object('code', v_code, 'prize', pz->>'id');
end $$;
