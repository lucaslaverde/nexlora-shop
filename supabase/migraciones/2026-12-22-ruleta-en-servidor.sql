-- Nexlora Shop · 22 de diciembre de 2026
-- El premio de los juegos (ruleta, raspa, cajas) lo elige el SERVIDOR, no el navegador.
-- · Cada jugada queda en game_plays (solo el dueño la lee).
-- · Una jugada por persona y juego: se busca por celular O por correo, así cambiar uno de los dos no da otro premio.
-- · Si el juego pide los datos antes (como Devier), play_game recibe el contacto y entrega premio y código de una vez.
-- · Si los pide después, play_game entrega un tiquete con el premio y claim_prize lo cobra con el contacto.
-- claim_prize cambia su 3.er parámetro (antes el premio que mandaba el navegador, ahora el tiquete).

create table if not exists public.game_plays (
  id text primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  game text not null,
  prize text not null,
  phone text not null default '',
  email text not null default '',
  code text,
  created_at timestamptz not null default now(),
  claimed_at timestamptz
);
create index if not exists game_plays_phone_idx on public.game_plays (shop_id, game, phone) where phone <> '';
create index if not exists game_plays_email_idx on public.game_plays (shop_id, game, email) where email <> '';
create index if not exists game_plays_time_idx on public.game_plays (shop_id, created_at);
alter table public.game_plays enable row level security;
revoke all on public.game_plays from anon, authenticated;
grant select on public.game_plays to authenticated;
drop policy if exists game_plays_owner on public.game_plays;
create policy game_plays_owner on public.game_plays for select to authenticated using (public.nx_is_owner(shop_id));

-- Premio al azar según el peso de cada uno.
create or replace function public.nx_pick_prize(g jsonb) returns jsonb
language plpgsql volatile set search_path = public as $$
declare total numeric; r numeric; p jsonb;
begin
  select coalesce(sum(greatest(0, coalesce((value->>'weight')::numeric, 0))), 0) into total from jsonb_array_elements(coalesce(g->'prizes', '[]'));
  if total <= 0 then return (select value from jsonb_array_elements(coalesce(g->'prizes', '[]')) limit 1); end if;
  r := random() * total;
  for p in select value from jsonb_array_elements(g->'prizes') loop
    r := r - greatest(0, coalesce((p->>'weight')::numeric, 0));
    if r < 0 then return p; end if;
  end loop;
  return (select value from jsonb_array_elements(g->'prizes') offset jsonb_array_length(g->'prizes') - 1 limit 1);
end $$;

-- Juego activo de la tienda.
create or replace function public.nx_active_game(p_shop uuid, p_game text) returns jsonb
language sql stable security definer set search_path = public as $$
  select value from public.shop_admin a, jsonb_array_elements(coalesce(a.data->'games', '[]'))
  where a.shop_id = p_shop and value->>'id' = p_game and coalesce((value->>'active')::boolean, false) limit 1 $$;

-- Ya jugó (por celular o por correo): devuelve su premio y su código.
create or replace function public.nx_prev_play(p_shop uuid, p_game text, ph text, em text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare gp public.game_plays; prev jsonb;
begin
  select * into gp from public.game_plays where shop_id = p_shop and game = p_game and claimed_at is not null
    and ((ph <> '' and phone = ph) or (em <> '' and email = em)) order by claimed_at limit 1;
  if gp.id is not null then return jsonb_build_object('prize', gp.prize, 'code', gp.code, 'again', true); end if;
  -- Ganadores de antes del 22/12 (solo tenían código).
  select c.data into prev from public.codes c where c.shop_id = p_shop and c.data->>'origin' = 'juego:' || p_game
    and c.data->>'contactKey' in (nullif(ph, ''), nullif(em, '')) limit 1;
  if prev is not null then return jsonb_build_object('prize', null, 'code', prev->>'code', 'again', true); end if;
  return null;
end $$;

-- Cobra una jugada: emite el código (personal, 1 uso, con vencimiento) y manda el lead a la bandeja.
create or replace function public.nx_settle_play(p_shop uuid, g jsonb, p_play text, ph text, em text, p_contact jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare gp public.game_plays; pz jsonb; key text := coalesce(nullif(ph, ''), em); v_code text; letters text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; n int;
begin
  select count(*) into n from public.records where shop_id = p_shop and kind = 'inbox' and created_at > now() - interval '1 hour' and data->>'type' = 'juego';
  if n >= 300 then raise exception 'Intenta más tarde'; end if;
  select * into gp from public.game_plays where id = p_play;
  select value into pz from jsonb_array_elements(g->'prizes') where value->>'id' = gp.prize limit 1;
  if pz is null then raise exception 'Premio no válido'; end if;
  if pz->>'kind' in ('porcentaje', 'fijo', 'envio') then
    loop
      v_code := 'GANA-' || (select string_agg(substr(letters, 1 + floor(random() * length(letters))::int, 1), '') from generate_series(1, 5));
      exit when not exists (select 1 from public.codes c where c.shop_id = p_shop and c.code = v_code);
    end loop;
    insert into public.codes (shop_id, code, data) values (p_shop, v_code, jsonb_build_object('id', 'd_' || lower(v_code), 'code', v_code, 'type', pz->>'kind', 'value', coalesce((pz->>'value')::numeric, 0),
      'minSubtotal', coalesce((g->>'minSubtotal')::numeric, 0), 'uses', 0, 'limit', 1, 'active', true, 'personal', true, 'contactKey', key,
      'endsAt', to_char((now() + make_interval(days => coalesce((g->>'codeDays')::int, 7))) at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'origin', 'juego:' || (g->>'id'), 'createdAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')));
  end if;
  update public.game_plays set phone = ph, email = em, code = v_code, claimed_at = now() where id = p_play;
  insert into public.records (shop_id, kind, id, data) values (p_shop, 'inbox', 'in_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
    jsonb_build_object('type', 'juego', 'game', g->>'id', 'prize', pz->>'id', 'code', v_code, 'contact', jsonb_build_object('name', left(coalesce(p_contact->>'name', ''), 80),
      'email', em, 'phone', ph, 'birthday', left(coalesce(p_contact->>'birthday', ''), 10), 'marketing', coalesce((p_contact->>'marketing')::boolean, false)),
      'answer', left(coalesce(p_contact->>'answer', ''), 80), 'tag', left(coalesce(p_contact->>'tag', ''), 40), 'at', now()));
  return jsonb_build_object('prize', pz->>'id', 'code', v_code);
end $$;

-- ---------- Público: jugar ----------
-- Con contacto (datos antes de girar): premio + código. Sin contacto: tiquete + premio, se cobra con claim_prize.
create or replace function public.play_game(p_slug text, p_game text, p_contact jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare s public.shops; g jsonb; pz jsonb; prev jsonb; ph text; em text; pid text; n int;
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
    perform pg_advisory_xact_lock(hashtext(s.id::text || p_game || 'p' || ph)); perform pg_advisory_xact_lock(hashtext(s.id::text || p_game || 'e' || em));
    prev := public.nx_prev_play(s.id, p_game, ph, em);
    if prev is not null then return prev; end if;
  end if;
  select count(*) into n from public.game_plays where shop_id = s.id and created_at > now() - interval '1 hour';
  if n >= 2000 then raise exception 'Intenta más tarde'; end if;
  pz := public.nx_pick_prize(g);
  if pz is null then raise exception 'Este juego no tiene premios'; end if;
  pid := 'gp_' || replace(gen_random_uuid()::text, '-', '');
  insert into public.game_plays (id, shop_id, game, prize) values (pid, s.id, p_game, pz->>'id');
  if p_contact is null then return jsonb_build_object('ticket', pid, 'prize', pz->>'id'); end if;
  return public.nx_settle_play(s.id, g, pid, ph, em, p_contact);
end $$;

-- ---------- Público: cobrar el premio de un tiquete ----------
drop function if exists public.claim_prize(text, text, text, jsonb);
create or replace function public.claim_prize(p_slug text, p_game text, p_ticket text, p_contact jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare s public.shops; g jsonb; prev jsonb; ph text; em text; pid text; gp public.game_plays;
begin
  select * into s from public.shops where slug = lower(p_slug);
  if s.id is null then raise exception 'Tienda no encontrada'; end if;
  g := public.nx_active_game(s.id, p_game);
  if g is null then raise exception 'Este juego ya terminó'; end if;
  ph := coalesce(nullif(public.nx_phone(p_contact->>'phone'), ''), '');
  if length(ph) < 10 then ph := ''; end if;
  em := case when coalesce(p_contact->>'email', '') ~ '^\S+@\S+\.\S+$' then lower(btrim(p_contact->>'email')) else '' end;
  if ph = '' and em = '' then raise exception 'Escribe un WhatsApp (10 dígitos) o un correo válido.'; end if;
  -- Primero el tiquete: sin uno vigente no se consulta nada.
  select * into gp from public.game_plays where id = p_ticket and shop_id = s.id and game = p_game and created_at > now() - interval '1 day' for update;
  if gp.id is null then raise exception 'Este premio ya no es válido. Vuelve a jugar.'; end if;
  -- Ya jugó: recibe lo mismo de la primera vez.
  perform pg_advisory_xact_lock(hashtext(s.id::text || p_game || 'p' || ph)); perform pg_advisory_xact_lock(hashtext(s.id::text || p_game || 'e' || em));
  prev := public.nx_prev_play(s.id, p_game, ph, em);
  if prev is not null then return prev; end if;
  if gp.claimed_at is not null then raise exception 'Este premio ya no es válido. Vuelve a jugar.'; end if;
  pid := gp.id;
  return public.nx_settle_play(s.id, g, pid, ph, em, p_contact);
end $$;

revoke execute on function public.nx_pick_prize(jsonb), public.nx_active_game(uuid, text), public.nx_prev_play(uuid, text, text, text),
  public.nx_settle_play(uuid, jsonb, text, text, text, jsonb), public.play_game(text, text, jsonb), public.claim_prize(text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.play_game(text, text, jsonb), public.claim_prize(text, text, text, jsonb) to anon, authenticated;
