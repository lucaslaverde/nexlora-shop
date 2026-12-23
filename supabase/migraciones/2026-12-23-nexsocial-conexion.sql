-- Conectar una tienda con NexSocial: el dueño genera un código de un solo uso en el panel
-- y lo escribe en NexSocial, que lo canjea para saber qué tienda es. Solo añade.
-- Deshacer: 2026-12-23-nexsocial-conexion-deshacer.sql
create table if not exists public.nexsocial_links (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  code_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes',
  used_at timestamptz
);
alter table public.nexsocial_links enable row level security;
revoke all on public.nexsocial_links from anon, authenticated;

-- Intentos fallidos de canje, para frenar a quien pruebe códigos al azar.
create table if not exists public.nexsocial_link_fails (at timestamptz not null default now());
alter table public.nexsocial_link_fails enable row level security;
revoke all on public.nexsocial_link_fails from anon, authenticated;

-- Solo el dueño. Un código vivo por tienda: crear uno nuevo anula el anterior.
create or replace function public.nexsocial_link_create(p_shop uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare letters text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; raw bytea; v_code text := ''; rec public.nexsocial_links;
begin
  if not public.nx_is_owner(p_shop) then raise exception 'Solo el dueño de la tienda puede conectarla con NexSocial'; end if;
  delete from public.nexsocial_links where shop_id = p_shop and used_at is null;
  raw := decode(replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), 'hex');
  for i in 0..7 loop v_code := v_code || substr(letters, (get_byte(raw, i) % 32) + 1, 1); end loop;
  insert into public.nexsocial_links (shop_id, code_hash) values (p_shop, public.nx_sha(v_code)) returning * into rec;
  return jsonb_build_object('code', v_code, 'expires_at', rec.expires_at);
end $$;

-- Lo llama el servidor de NexSocial con la clave pública. Devuelve la tienda una sola vez.
create or replace function public.nexsocial_link_redeem(p_code text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')); l public.nexsocial_links; s public.shops;
begin
  delete from public.nexsocial_link_fails where at < now() - interval '1 minute';
  if (select count(*) from public.nexsocial_link_fails) >= 30 then return null; end if;
  select * into l from public.nexsocial_links where code_hash = public.nx_sha(v_code) and used_at is null and expires_at > now() and length(v_code) = 8 for update;
  if l.id is null then insert into public.nexsocial_link_fails default values; return null; end if;
  update public.nexsocial_links set used_at = now() where id = l.id;
  select * into s from public.shops where id = l.shop_id;
  return jsonb_build_object('slug', s.slug, 'name', s.name, 'code', s.code);
end $$;

revoke execute on function public.nexsocial_link_create(uuid) from public, anon;
grant execute on function public.nexsocial_link_create(uuid) to authenticated;
revoke execute on function public.nexsocial_link_redeem(text) from public;
grant execute on function public.nexsocial_link_redeem(text) to anon, authenticated;
