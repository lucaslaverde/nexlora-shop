-- ---------- Business publica en NexSocial (migración 2026-12-29-nexsocial-publicar) ----------
-- La función «business» deja aquí lo que se quiere publicar y recibe un permiso de un solo uso (2 minutos).
-- A NexSocial solo le llega el permiso: lo canjea con la clave pública y lee la tienda, el texto y las fotos.
-- Solo se guarda el hash del permiso. Se puede correr varias veces. Deshacer: 2026-12-29-nexsocial-publicar-deshacer.sql
create table if not exists public.nexsocial_tickets (
  token_hash text primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  payload jsonb not null,
  expires_at timestamptz not null default now() + interval '2 minutes'
);
alter table public.nexsocial_tickets enable row level security;
revoke all on public.nexsocial_tickets from anon, authenticated;

create or replace function public.nexsocial_ticket_create(p_shop uuid, p_payload jsonb) returns text
language plpgsql volatile security definer set search_path = public as $$
declare v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  delete from public.nexsocial_tickets where expires_at < now();
  insert into public.nexsocial_tickets (token_hash, shop_id, payload) values (public.nx_sha(v_token), p_shop, p_payload);
  return v_token;
end $$;
revoke execute on function public.nexsocial_ticket_create(uuid, jsonb) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.nexsocial_ticket_create(uuid, jsonb) to service_role';
  end if;
end $$;

-- Lo llama el servidor de NexSocial. El permiso se borra al canjearlo: sirve una vez. 64 cifras hexadecimales no se adivinan.
create or replace function public.nexsocial_ticket_redeem(p_ticket text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare t public.nexsocial_tickets; s public.shops;
begin
  if coalesce(p_ticket, '') !~ '^[0-9a-f]{64}$' then return null; end if;
  delete from public.nexsocial_tickets where token_hash = public.nx_sha(p_ticket) returning * into t;
  if t.token_hash is null or t.expires_at < now() then return null; end if;
  select * into s from public.shops where id = t.shop_id;
  return t.payload || jsonb_build_object('slug', s.slug, 'code', s.code);
end $$;
revoke execute on function public.nexsocial_ticket_redeem(text) from public;
grant execute on function public.nexsocial_ticket_redeem(text) to anon, authenticated;

-- El programador también despierta por lo que va a NexSocial.
create or replace function public.biz_publish_tick() returns void
language plpgsql volatile security definer set search_path = public as $$
declare k text; base text;
begin
  if not exists (select 1 from public.biz_posts where status = 'programada' and scheduled_at <= now() and networks && array['instagram', 'facebook', 'nexsocial']::text[]) then return; end if;
  select secret into k from public.nexo_internal where id = 1;
  base := current_setting('app.nexo_url', true);
  if coalesce(base, '') = '' then base := (select value from public.nexo_settings where key = 'functions_url'); end if;
  if coalesce(base, '') = '' or k is null then return; end if;
  perform net.http_post(url := base || '/business?accion=vencidas', body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-nexo-internal', k));
end $$;
revoke execute on function public.biz_publish_tick() from public, anon, authenticated;

-- Si una red falló y las otras salieron, al reprogramar se recuerda lo que ya salió: no se publica dos veces.
create or replace function public.biz_post_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and new.status = 'programada' and old.status = 'fallida' then
    new.tries := 0;
    new.results := (select coalesce(jsonb_object_agg(key, value), '{}') from jsonb_each(old.results) where jsonb_typeof(value) = 'object' and value ? 'id');
  end if;
  return new;
end $$;
