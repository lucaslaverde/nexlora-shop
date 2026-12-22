-- Deshace 2026-12-22-ruleta-en-servidor.sql: vuelve la función claim_prize de antes (el navegador manda el premio).
-- La tabla game_plays NO se borra (guarda las jugadas); queda sin uso.
drop function if exists public.play_game(text, text, jsonb);
drop function if exists public.nx_settle_play(uuid, jsonb, text, text, text, jsonb);
drop function if exists public.nx_prev_play(uuid, text, text, text);
drop function if exists public.nx_active_game(uuid, text);
drop function if exists public.nx_pick_prize(jsonb);
drop function if exists public.claim_prize(text, text, text, jsonb);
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
  select value into pz from jsonb_array_elements(g->'prizes') where value->>'id' = p_prize limit 1;
  if pz is null then raise exception 'Premio no válido'; end if;
  -- Ya jugó: se le devuelve el mismo código.
  select c.data into prev from public.codes c where c.shop_id = s.id and c.data->>'origin' = 'juego:' || p_game and c.data->>'contactKey' = key limit 1;
  if prev is not null then return jsonb_build_object('code', prev->>'code', 'again', true); end if;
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
  return jsonb_build_object('code', v_code);
end $$;

revoke execute on function public.claim_prize(text, text, text, jsonb) from public;
grant execute on function public.claim_prize(text, text, text, jsonb) to anon, authenticated;
