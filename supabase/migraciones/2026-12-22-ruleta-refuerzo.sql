-- Nexlora Shop · 22 de diciembre de 2026 (refuerzo de la ruleta en el servidor)
-- · Sin datos: un tiquete abierto por conexión y juego. Pedir otro devuelve el mismo, así no se puede pedir hasta sacar el premio mayor.
-- · Ruleta con datos antes: el servidor exige celular Y correo (la página ya los pedía).
-- Solo agrega la columna ip y cambia play_game. Deshacer: volver a correr play_game de 2026-12-22-ruleta-en-servidor.sql.
alter table public.game_plays add column if not exists ip text not null default '';

create or replace function public.play_game(p_slug text, p_game text, p_contact jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare s public.shops; g jsonb; pz jsonb; prev jsonb; ph text; em text; pid text; n int; v_ip text; open_gp public.game_plays;
begin
  select * into s from public.shops where slug = lower(p_slug);
  if s.id is null then raise exception 'Tienda no encontrada'; end if;
  g := public.nx_active_game(s.id, p_game);
  if g is null then raise exception 'Este juego ya terminó'; end if;
  -- Ruleta con datos antes: sin datos no hay jugada (si no, se podrían pedir tiquetes hasta sacar el premio mayor).
  if p_contact is null and g->>'type' = 'ruleta' and g->>'ask' in ('antes', 'before') then raise exception 'Escribe tus datos para girar.'; end if;
  if p_contact is not null then
    ph := coalesce(nullif(public.nx_phone(p_contact->>'phone'), ''), '');
    if length(ph) < 10 then ph := ''; end if;
    em := case when coalesce(p_contact->>'email', '') ~ '^\S+@\S+\.\S+$' then lower(btrim(p_contact->>'email')) else '' end;
    if ph = '' and em = '' then raise exception 'Escribe un WhatsApp (10 dígitos) o un correo válido.'; end if;
    if g->>'type' = 'ruleta' and g->>'ask' in ('antes', 'before') and (ph = '' or em = '') then raise exception 'Escribe tu celular (10 dígitos) y tu correo.'; end if;
    perform pg_advisory_xact_lock(hashtext(s.id::text || p_game || 'p' || ph)); perform pg_advisory_xact_lock(hashtext(s.id::text || p_game || 'e' || em));
    prev := public.nx_prev_play(s.id, p_game, ph, em);
    if prev is not null then return prev; end if;
  end if;
  select count(*) into n from public.game_plays where shop_id = s.id and created_at > now() - interval '1 hour';
  if n >= 2000 then raise exception 'Intenta más tarde'; end if;
  -- Sin datos: un tiquete abierto por conexión y juego (pedir otro devuelve el mismo; así no se puede pedir hasta sacar el premio mayor).
  if p_contact is null then
    v_ip := left(btrim(split_part(coalesce(nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for', ''), ',', 1)), 64);
    if v_ip <> '' then
      select * into open_gp from public.game_plays where shop_id = s.id and game = p_game and ip = v_ip and claimed_at is null and created_at > now() - interval '1 day' order by created_at desc limit 1;
      if open_gp.id is not null then return jsonb_build_object('ticket', open_gp.id, 'prize', open_gp.prize); end if;
    end if;
  end if;
  pz := public.nx_pick_prize(g);
  if pz is null then raise exception 'Este juego no tiene premios'; end if;
  pid := 'gp_' || replace(gen_random_uuid()::text, '-', '');
  insert into public.game_plays (id, shop_id, game, prize, ip) values (pid, s.id, p_game, pz->>'id', coalesce(v_ip, ''));
  if p_contact is null then return jsonb_build_object('ticket', pid, 'prize', pz->>'id'); end if;
  return public.nx_settle_play(s.id, g, pid, ph, em, p_contact);
end $$;
