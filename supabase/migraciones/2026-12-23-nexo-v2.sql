-- =====================================================================================
-- Nexo v2 · Nexo Web (tipo WhatsApp Web), equipo, cuentas de clientes, QR, tareas, fotos y avisos
-- Requiere 2026-12-22-nexo.sql. Se puede correr varias veces. Deshacer: 2026-12-23-nexo-v2-deshacer.sql
--
-- · Cada tienda tiene un CÓDIGO corto (ej. N3D7KQ) para encontrarla y diferenciar sus chats.
-- · Equipo: el dueño invita asesores (enlace o QR). Dueño y asesores leen y responden los chats
--   de esa tienda (nx_can_chat). Los asesores NO ven el panel ni los datos del CRM.
-- · Clientes con cuenta Nexo: ven todos sus chats con todas las tiendas en un solo lugar.
--   Leen sus mensajes con RLS (nunca las notas internas) y escriben con funciones.
-- · Inicio con QR (como WhatsApp Web): el computador muestra un QR, el celular con sesión lo
--   aprueba y la Edge Function entrega un enlace de un solo uso que solo el computador puede cobrar.
-- =====================================================================================

-- ---------- Código de tienda ----------
create or replace function public.nx_new_code() returns text
language plpgsql volatile set search_path = public as $$
declare a text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; c text; i int;
begin
  loop
    c := '';
    for i in 1..6 loop c := c || substr(a, 1 + floor(random() * length(a))::int, 1); end loop;
    exit when not exists (select 1 from public.shops where code = c);
  end loop;
  return c;
end $$;
alter table public.shops add column if not exists code text;
do $$ declare r record; begin
  for r in select id from public.shops where code is null loop
    update public.shops set code = public.nx_new_code() where id = r.id;
  end loop;
end $$;
-- Sin valor por defecto: create_shop corre con permisos del cliente y no puede llamar nx_new_code; lo pone el disparador.
alter table public.shops alter column code drop default;
alter table public.shops alter column code set not null;
create unique index if not exists shops_code on public.shops (code);
alter table public.shops drop constraint if exists shops_code_check;
alter table public.shops add constraint shops_code_check check (code ~ '^[A-HJ-NP-Z2-9]{6}$');
-- El código lo pone el servidor y no cambia (nadie puede copiar el de otra tienda).
create or replace function public.nx_code_lock() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.code := public.nx_new_code();
  elsif new.code is distinct from old.code then raise exception 'El código de la tienda no se puede cambiar'; end if;
  return new;
end $$;
drop trigger if exists nx_code_lock on public.shops;
create trigger nx_code_lock before insert or update on public.shops for each row execute function public.nx_code_lock();

-- ---------- Equipo ----------
create table if not exists public.shop_members (
  shop_id uuid not null references public.shops(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'agente' check (role in ('admin', 'agente')),
  name text not null default '' check (length(name) <= 60),
  email text not null default '',
  created_at timestamptz not null default now(),
  primary key (shop_id, user_id)
);
create index if not exists shop_members_user on public.shop_members (user_id);

create or replace function public.nx_can_chat(p_shop uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.shops where id = p_shop and owner_id = auth.uid())
      or exists (select 1 from public.shop_members where shop_id = p_shop and user_id = auth.uid()) $$;

-- Rol en la tienda: 'dueño', 'admin', 'agente' o '' (nunca null, para que los «not in» sí frenen).
create or replace function public.nx_shop_role(p_shop uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(case when exists (select 1 from public.shops where id = p_shop and owner_id = auth.uid()) then 'dueño'
    else (select role from public.shop_members where shop_id = p_shop and user_id = auth.uid()) end, '') $$;

-- ¿Este chat es del cliente con sesión? (sin pasar por las reglas de chat_threads)
create or replace function public.nx_my_thread(p_thread uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin return exists (select 1 from public.chat_threads where id = p_thread and customer_id = auth.uid() and auth.uid() is not null); end $$;

alter table public.shop_members enable row level security;
drop policy if exists shop_members_read on public.shop_members;
create policy shop_members_read on public.shop_members for select to authenticated using (public.nx_can_chat(shop_id));
revoke all on public.shop_members from anon, authenticated;
grant select on public.shop_members to authenticated;

create table if not exists public.shop_invites (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  token_hash text not null unique,
  role text not null default 'agente' check (role in ('admin', 'agente')),
  name text not null default '' check (length(name) <= 60),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references auth.users(id) on delete set null,
  used_at timestamptz
);
alter table public.shop_invites add column if not exists created_by uuid default auth.uid() references auth.users(id) on delete cascade;
alter table public.shop_invites enable row level security;
revoke all on public.shop_invites from anon, authenticated;

-- ---------- Perfil del usuario de Nexo (clientes y equipo) ----------
create table if not exists public.nexo_profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  name text not null default '' check (length(name) <= 60),
  phone text not null default '' check (length(phone) <= 20),
  updated_at timestamptz not null default now()
);
alter table public.nexo_profiles enable row level security;
drop policy if exists nexo_profiles_own on public.nexo_profiles;
create policy nexo_profiles_own on public.nexo_profiles for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.nexo_profiles from anon;
grant select, insert, update on public.nexo_profiles to authenticated;

-- ---------- Conversaciones: estado, asignado, etiquetas, cliente con cuenta, no leídos ----------
alter table public.chat_threads drop constraint if exists chat_threads_channel_check;
alter table public.chat_threads add constraint chat_threads_channel_check check (channel in ('web', 'whatsapp', 'sms', 'email', 'messenger', 'instagram'));
alter table public.chat_threads add column if not exists status text not null default 'abierto';
alter table public.chat_threads drop constraint if exists chat_threads_status_check;
alter table public.chat_threads add constraint chat_threads_status_check check (status in ('abierto', 'pendiente', 'cerrado'));
alter table public.chat_threads add column if not exists assignee uuid references auth.users(id) on delete set null;
alter table public.chat_threads add column if not exists tags text[] not null default '{}';
alter table public.chat_threads add column if not exists pinned boolean not null default false;
alter table public.chat_threads add column if not exists customer_id uuid references auth.users(id) on delete set null;
alter table public.chat_threads add column if not exists unread int not null default 0;
alter table public.chat_threads add column if not exists cust_unread int not null default 0;
alter table public.chat_threads add column if not exists last_preview text not null default '';
alter table public.chat_threads drop constraint if exists chat_threads_tags_check;
alter table public.chat_threads add constraint chat_threads_tags_check check (cardinality(tags) <= 12);
create unique index if not exists chat_threads_customer on public.chat_threads (shop_id, customer_id) where customer_id is not null and channel = 'web';
create index if not exists chat_threads_cust on public.chat_threads (customer_id, last_at desc) where customer_id is not null;

-- Solo se asigna a alguien del equipo de esa tienda (dueño o miembro).
create or replace function public.nexo_assignee_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.assignee is not null and new.assignee is distinct from old.assignee
     and not exists (select 1 from public.shops where id = new.shop_id and owner_id = new.assignee)
     and not exists (select 1 from public.shop_members where shop_id = new.shop_id and user_id = new.assignee) then
    raise exception 'Solo puedes asignar el chat a alguien del equipo';
  end if;
  return new;
end $$;
drop trigger if exists nexo_assignee_check on public.chat_threads;
create trigger nexo_assignee_check before update of assignee on public.chat_threads for each row execute function public.nexo_assignee_check();

-- El equipo solo cambia lo de atención (nunca de tienda, canal, dirección ni cliente).
revoke insert, update, delete on public.chat_threads from authenticated;
grant update (name, contact, status, assignee, tags, pinned, unread) on public.chat_threads to authenticated;

-- ---------- Mensajes: notas internas, quién envió, respuesta citada, reacciones ----------
alter table public.chat_messages drop constraint if exists chat_messages_dir_check;
alter table public.chat_messages add constraint chat_messages_dir_check check (dir in ('in', 'out', 'bot', 'note'));
alter table public.chat_messages add column if not exists sender uuid default auth.uid() references auth.users(id) on delete set null;
alter table public.chat_messages add column if not exists reply_to bigint;
alter table public.chat_messages add column if not exists reaction text not null default '' check (length(reaction) <= 16);
revoke insert, update, delete on public.chat_messages from authenticated;
grant insert (shop_id, thread_id, dir, body, meta, status, reply_to) on public.chat_messages to authenticated;
grant update (reaction) on public.chat_messages to authenticated;

-- Dueño y equipo (antes solo el dueño).
drop policy if exists chat_threads_owner on public.chat_threads;
create policy chat_threads_owner on public.chat_threads for all to authenticated
  using (public.nx_can_chat(shop_id)) with check (public.nx_can_chat(shop_id));
drop policy if exists chat_messages_owner on public.chat_messages;
create policy chat_messages_owner on public.chat_messages for all to authenticated
  using (public.nx_can_chat(shop_id))
  with check (public.nx_can_chat(shop_id) and dir in ('out', 'note') and exists (select 1 from public.chat_threads t where t.id = thread_id and t.shop_id = chat_messages.shop_id));
-- El cliente con cuenta lee sus mensajes (nunca las notas internas). Así también le llega Realtime.
drop policy if exists chat_messages_customer on public.chat_messages;
create policy chat_messages_customer on public.chat_messages for select to authenticated
  using (dir <> 'note' and public.nx_my_thread(thread_id));

-- No leídos y vista previa, en el servidor (sirve igual para panel, Nexo Web y el cliente).
create or replace function public.nexo_touch() returns trigger
language plpgsql volatile security definer set search_path = public as $$
declare prev text;
begin
  if new.dir = 'note' then return new; end if;
  prev := left(regexp_replace(new.body, '\s+', ' ', 'g'), 120);
  if new.dir = 'in' then
    update public.chat_threads set unread = unread + 1, last_preview = prev, last_at = now(), last_in_at = now(),
      status = case when status = 'cerrado' then 'abierto' else status end where id = new.thread_id;
  else
    update public.chat_threads set cust_unread = cust_unread + 1, last_preview = prev, last_at = now(),
      unread = case when new.dir = 'out' then 0 else unread end where id = new.thread_id;
  end if;
  return new;
end $$;
drop trigger if exists nexo_touch on public.chat_messages;
create trigger nexo_touch after insert on public.chat_messages for each row execute function public.nexo_touch();

-- El chat web público nunca devuelve notas internas; ahora incluye fotos y archivos.
create or replace function public.chat_poll(p_slug text, p_thread uuid, p_token text, p_after bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t public.chat_threads;
begin
  t := public.nx_chat_thread(p_slug, p_thread, p_token);
  if t.id is null then return null; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'dir', m.dir, 'body', m.body, 'at', m.created_at, 'products', m.meta->'products', 'media', m.meta->'media', 'status', m.status) order by m.id), '[]')
    from (select * from public.chat_messages where thread_id = t.id and dir <> 'note' and id > coalesce(p_after, 0) order by id limit 200) m);
end $$;

-- Lo que entra por canales externos (ahora también Messenger e Instagram).
create or replace function public.nexo_inbound(p_shop uuid, p_channel text, p_address text, p_name text, p_body text, p_ext text, p_meta jsonb) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare tid uuid; mid bigint;
begin
  if p_channel not in ('whatsapp', 'sms', 'email', 'messenger', 'instagram') then raise exception 'canal'; end if;
  if coalesce(p_address, '') = '' then raise exception 'sin remitente'; end if;
  insert into public.chat_threads as t (shop_id, channel, address, name, last_in_at, last_at)
    values (p_shop, p_channel, left(p_address, 120), left(coalesce(p_name, ''), 80), now(), now())
    on conflict (shop_id, channel, address) where channel <> 'web'
    do update set last_in_at = now(), last_at = now(), name = case when t.name = '' then excluded.name else t.name end
    returning id into tid;
  insert into public.chat_messages (shop_id, thread_id, dir, body, meta, ext_id, sender)
    values (p_shop, tid, 'in', left(coalesce(nullif(btrim(p_body), ''), '[mensaje sin texto]'), 4096), coalesce(p_meta, '{}'), nullif(p_ext, ''), null)
    on conflict (shop_id, ext_id) where ext_id is not null do nothing
    returning id into mid;
  return mid;
end $$;

create or replace function public.nexo_thread_for(p_shop uuid, p_channel text, p_address text, p_name text) returns public.chat_threads
language plpgsql volatile security definer set search_path = public as $$
declare t public.chat_threads;
begin
  if p_channel not in ('whatsapp', 'sms', 'email', 'messenger', 'instagram') or coalesce(p_address, '') = '' then raise exception 'destino'; end if;
  insert into public.chat_threads as x (shop_id, channel, address, name) values (p_shop, p_channel, left(p_address, 120), left(coalesce(p_name, ''), 80))
    on conflict (shop_id, channel, address) where channel <> 'web' do update set name = case when x.name = '' then excluded.name else x.name end
    returning * into t;
  return t;
end $$;
revoke execute on function public.nexo_thread_for(uuid, text, text, text) from public, anon, authenticated;

-- ---------- Tareas y respuestas rápidas del equipo ----------
create table if not exists public.chat_tasks (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  thread_id uuid references public.chat_threads(id) on delete set null,
  title text not null check (length(title) between 1 and 200),
  notes text not null default '' check (length(notes) <= 2000),
  due_at timestamptz,
  done boolean not null default false,
  done_at timestamptz,
  assignee uuid references auth.users(id) on delete set null,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists chat_tasks_shop on public.chat_tasks (shop_id, done, due_at);
alter table public.chat_tasks enable row level security;
drop policy if exists chat_tasks_team on public.chat_tasks;
create policy chat_tasks_team on public.chat_tasks for all to authenticated using (public.nx_can_chat(shop_id))
  with check (public.nx_can_chat(shop_id) and (thread_id is null or exists (select 1 from public.chat_threads t where t.id = thread_id and t.shop_id = chat_tasks.shop_id)));
revoke all on public.chat_tasks from anon;
grant select, insert, update, delete on public.chat_tasks to authenticated;

create table if not exists public.chat_quick (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  shortcut text not null check (shortcut ~ '^[a-z0-9_-]{1,24}$'),
  body text not null check (length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  unique (shop_id, shortcut)
);
alter table public.chat_quick enable row level security;
drop policy if exists chat_quick_team on public.chat_quick;
create policy chat_quick_team on public.chat_quick for all to authenticated using (public.nx_can_chat(shop_id)) with check (public.nx_can_chat(shop_id));
revoke all on public.chat_quick from anon;
grant select, insert, update, delete on public.chat_quick to authenticated;

-- ---------- Avisos push (celular y computador) ----------
create table if not exists public.nexo_push (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null unique check (length(endpoint) <= 800
    and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/'),
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  created_at timestamptz not null default now()
);
alter table public.nexo_push enable row level security;
drop policy if exists nexo_push_own on public.nexo_push;
create policy nexo_push_own on public.nexo_push for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.nexo_push from anon;
grant select, insert, delete on public.nexo_push to authenticated;

-- Secreto interno: la base le avisa a la Edge Function (avisos push e IA) firmando con él.
create table if not exists public.nexo_internal (id int primary key check (id = 1), secret text not null);
insert into public.nexo_internal (id, secret) values (1, replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')) on conflict (id) do nothing;
alter table public.nexo_internal enable row level security;
revoke all on public.nexo_internal from anon, authenticated;

-- Cada mensaje de cliente despierta a la Edge Function (avisos push + IA en el servidor).
create or replace function public.nexo_wake() returns trigger
language plpgsql volatile security definer set search_path = public as $$
declare k text; base text;
begin
  if new.dir = 'note' then return new; end if;
  -- Respuestas de la tienda: solo si el cliente tiene cuenta (para avisarle a su celular).
  if new.dir <> 'in' and not exists (select 1 from public.chat_threads where id = new.thread_id and customer_id is not null) then return new; end if;
  select secret into k from public.nexo_internal where id = 1;
  base := current_setting('app.nexo_url', true);
  if coalesce(base, '') = '' then base := (select value from public.nexo_settings where key = 'functions_url'); end if;
  if coalesce(base, '') = '' or k is null then return new; end if;
  begin
    perform net.http_post(url := base || '/nexo?canal=interno', body := jsonb_build_object('message', new.id),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-nexo-internal', k));
  exception when others then null;
  end;
  return new;
end $$;
create table if not exists public.nexo_settings (key text primary key, value text not null);
alter table public.nexo_settings enable row level security;
revoke all on public.nexo_settings from anon, authenticated;
drop trigger if exists nexo_wake on public.chat_messages;
create trigger nexo_wake after insert on public.chat_messages for each row execute function public.nexo_wake();

-- ---------- Inicio con QR ----------
create table if not exists public.nexo_qr (
  id uuid primary key default gen_random_uuid(),
  secret_hash text not null,
  ua text not null default '',
  created_at timestamptz not null default now(),
  seen boolean not null default false,
  approved_by uuid references auth.users(id) on delete cascade,
  token_hash text,
  done boolean not null default false
);
alter table public.nexo_qr enable row level security;
revoke all on public.nexo_qr from anon, authenticated;

-- El computador pide un QR. Devuelve el id (va en el QR) y un secreto (solo lo guarda el computador).
create or replace function public.nexo_qr_new(p_ua text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare sec text; qid uuid; n int;
begin
  delete from public.nexo_qr where created_at < now() - interval '1 hour';
  select count(*) into n from public.nexo_qr where created_at > now() - interval '1 minute';
  if n >= 120 then raise exception 'Muchos códigos a la vez. Intenta en un minuto.'; end if;
  sec := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.nexo_qr (secret_hash, ua) values (public.nx_sha(sec), left(coalesce(p_ua, ''), 160)) returning id into qid;
  return jsonb_build_object('id', qid, 'secret', sec);
end $$;

-- El computador pregunta si ya lo aprobaron. El enlace de un solo uso sale UNA vez.
create or replace function public.nexo_qr_poll(p_id uuid, p_secret text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare q public.nexo_qr; tok text;
begin
  select * into q from public.nexo_qr where id = p_id and secret_hash = public.nx_sha(p_secret) and length(coalesce(p_secret, '')) >= 32;
  if q.id is null or q.done then return jsonb_build_object('estado', 'vencido'); end if;
  if q.token_hash is not null then
    tok := q.token_hash;
    update public.nexo_qr set token_hash = null, done = true where id = q.id;
    return jsonb_build_object('estado', 'listo', 'token_hash', tok);
  end if;
  if q.created_at < now() - interval '3 minutes' then return jsonb_build_object('estado', 'vencido'); end if;
  return jsonb_build_object('estado', case when q.seen then 'escaneado' else 'esperando' end);
end $$;

-- El celular (con sesión) abre el QR: ve en qué navegador va a entrar antes de aprobar.
create or replace function public.nexo_qr_info(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare q public.nexo_qr;
begin
  if auth.uid() is null then raise exception 'Inicia sesión primero'; end if;
  select * into q from public.nexo_qr where id = p_id;
  if q.id is null or q.done or q.approved_by is not null or q.created_at < now() - interval '3 minutes' then return jsonb_build_object('ok', false); end if;
  update public.nexo_qr set seen = true where id = q.id;
  return jsonb_build_object('ok', true, 'ua', q.ua, 'at', q.created_at);
end $$;

-- Solo la Edge Function (llave de servicio) guarda el enlace aprobado.
create or replace function public.nexo_qr_set(p_id uuid, p_user uuid, p_hash text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  update public.nexo_qr set approved_by = p_user, token_hash = p_hash
    where id = p_id and approved_by is null and not done and created_at > now() - interval '3 minutes';
  return found;
end $$;

-- ---------- Tiendas del usuario y equipo ----------
create or replace function public.nexo_my_shops() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x->>'name'), '[]') from (
    select jsonb_build_object('id', s.id, 'slug', s.slug, 'name', s.name, 'code', s.code, 'role', 'dueño') x from public.shops s where s.owner_id = auth.uid()
    union all
    select jsonb_build_object('id', s.id, 'slug', s.slug, 'name', s.name, 'code', s.code, 'role', m.role) from public.shop_members m join public.shops s on s.id = m.shop_id where m.user_id = auth.uid()
  ) q $$;

-- Busca una tienda por su código (o su dirección) para escribirle.
create or replace function public.nexo_shop_by_code(p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('slug', slug, 'name', name, 'code', code) from public.shops
  where code = upper(btrim(coalesce(p_code, ''))) or slug = lower(btrim(coalesce(p_code, '')))
  order by (code = upper(btrim(coalesce(p_code, '')))) desc limit 1 $$;

create or replace function public.nexo_team(p_shop uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare own uuid;
begin
  if not public.nx_can_chat(p_shop) then raise exception 'Sin permiso'; end if;
  select owner_id into own from public.shops where id = p_shop;
  return jsonb_build_object(
    'members', (select coalesce(jsonb_agg(jsonb_build_object('user_id', u.id, 'role', 'dueño', 'name', coalesce(nullif(p.name, ''), split_part(u.email, '@', 1)), 'email', u.email)), '[]')
                from auth.users u left join public.nexo_profiles p on p.user_id = u.id where u.id = own)
             || (select coalesce(jsonb_agg(jsonb_build_object('user_id', m.user_id, 'role', m.role, 'name', coalesce(nullif(m.name, ''), nullif(p.name, ''), split_part(m.email, '@', 1)), 'email', m.email) order by m.created_at), '[]')
                from public.shop_members m left join public.nexo_profiles p on p.user_id = m.user_id where m.shop_id = p_shop),
    'invites', case when public.nx_shop_role(p_shop) in ('dueño', 'admin') then
                (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'role', i.role, 'name', i.name, 'expires_at', i.expires_at) order by i.created_at desc), '[]')
                 from public.shop_invites i where i.shop_id = p_shop and i.used_at is null and i.expires_at > now()) else '[]' end);
end $$;

-- El dueño (o un admin) crea una invitación. El enlace lleva un token; en la base queda su SHA-256.
create or replace function public.nexo_invite_create(p_shop uuid, p_role text, p_name text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare tok text; n int;
begin
  if public.nx_shop_role(p_shop) not in ('dueño', 'admin') then raise exception 'Solo el dueño o un administrador invita al equipo'; end if;
  if p_role not in ('admin', 'agente') then raise exception 'Rol no válido'; end if;
  if p_role = 'admin' and public.nx_shop_role(p_shop) <> 'dueño' then raise exception 'Solo el dueño crea administradores'; end if;
  select count(*) into n from public.shop_invites where shop_id = p_shop and used_at is null and expires_at > now();
  if n >= 30 then raise exception 'Tienes muchas invitaciones abiertas: borra alguna primero'; end if;
  select count(*) into n from public.shop_members where shop_id = p_shop;
  if n >= 50 then raise exception 'El equipo llegó al máximo de 50 personas'; end if;
  tok := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.shop_invites (shop_id, token_hash, role, name) values (p_shop, public.nx_sha(tok), p_role, left(btrim(coalesce(p_name, '')), 60));
  return tok;
end $$;

create or replace function public.nexo_invite_info(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('shop', s.name, 'code', s.code, 'role', i.role) from public.shop_invites i join public.shops s on s.id = i.shop_id
  where i.token_hash = public.nx_sha(p_token) and i.used_at is null and i.expires_at > now() and length(coalesce(p_token, '')) >= 32 $$;

create or replace function public.nexo_invite_accept(p_token text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare i public.shop_invites; em text;
begin
  if auth.uid() is null then raise exception 'Inicia sesión primero'; end if;
  select * into i from public.shop_invites where token_hash = public.nx_sha(p_token) and used_at is null and expires_at > now() and length(coalesce(p_token, '')) >= 32 for update;
  if i.id is null then raise exception 'La invitación venció o ya se usó. Pide una nueva.'; end if;
  if exists (select 1 from public.shops where id = i.shop_id and owner_id = auth.uid()) then raise exception 'Ya eres el dueño de esta tienda'; end if;
  -- Quien invitó debe seguir siendo dueño o administrador (si lo sacaron, su invitación no vale).
  if i.created_by is not null and public.nexo_srv_role(i.shop_id, i.created_by) not in ('dueño', 'admin') then raise exception 'La invitación venció o ya se usó. Pide una nueva.'; end if;
  select email into em from auth.users where id = auth.uid();
  insert into public.shop_members (shop_id, user_id, role, name, email) values (i.shop_id, auth.uid(), i.role, i.name, coalesce(em, ''))
    on conflict (shop_id, user_id) do update set role = excluded.role;
  update public.shop_invites set used_by = auth.uid(), used_at = now() where id = i.id;
  return jsonb_build_object('shop', i.shop_id);
end $$;

create or replace function public.nexo_invite_revoke(p_shop uuid, p_id uuid) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if public.nx_shop_role(p_shop) not in ('dueño', 'admin') then raise exception 'Sin permiso'; end if;
  delete from public.shop_invites where id = p_id and shop_id = p_shop;
  return found;
end $$;

-- El dueño quita a alguien (un admin quita asesores); cualquiera puede salirse.
create or replace function public.nexo_member_remove(p_shop uuid, p_user uuid) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare me text; target text;
begin
  me := public.nx_shop_role(p_shop);
  select role into target from public.shop_members where shop_id = p_shop and user_id = p_user;
  if target is null then return false; end if;
  if not (p_user = auth.uid() or me = 'dueño' or (me = 'admin' and target = 'agente')) then raise exception 'Sin permiso'; end if;
  delete from public.shop_members where shop_id = p_shop and user_id = p_user;
  delete from public.shop_invites where shop_id = p_shop and created_by = p_user and used_at is null;
  update public.chat_threads set assignee = null where shop_id = p_shop and assignee = p_user;
  return true;
end $$;

-- ---------- Cliente con cuenta Nexo ----------
create or replace function public.nexo_me_threads() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'shop', s.name, 'code', s.code, 'slug', s.slug, 'preview', t.last_preview,
    'at', t.last_at, 'unread', t.cust_unread, 'status', t.status) order by t.last_at desc), '[]')
  from public.chat_threads t join public.shops s on s.id = t.shop_id where t.customer_id = auth.uid() $$;

create or replace function public.nexo_me_start(p_code text) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare s public.shops; tid uuid; em text; nm text; n int;
begin
  if auth.uid() is null then raise exception 'Inicia sesión primero'; end if;
  select * into s from public.shops where code = upper(btrim(coalesce(p_code, ''))) or slug = lower(btrim(coalesce(p_code, '')))
    order by (code = upper(btrim(coalesce(p_code, '')))) desc limit 1;
  if s.id is null then raise exception 'No encontramos una tienda con ese código'; end if;
  select id into tid from public.chat_threads where shop_id = s.id and customer_id = auth.uid() and channel = 'web';
  if tid is not null then return tid; end if;
  select count(*) into n from public.chat_threads where customer_id = auth.uid() and created_at > now() - interval '1 hour';
  if n >= 20 then raise exception 'Abriste muchos chats seguidos. Intenta más tarde.'; end if;
  select email into em from auth.users where id = auth.uid();
  select name into nm from public.nexo_profiles where user_id = auth.uid();
  insert into public.chat_threads (shop_id, channel, address, name, contact, customer_id)
    values (s.id, 'web', '', left(coalesce(nullif(nm, ''), split_part(coalesce(em, ''), '@', 1)), 80),
      jsonb_build_object('email', coalesce(em, ''), 'account', true, 'phone', coalesce((select phone from public.nexo_profiles where user_id = auth.uid()), '')), auth.uid())
    returning id into tid;
  return tid;
end $$;

create or replace function public.nexo_me_post(p_thread uuid, p_text text, p_reply bigint default null) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare t public.chat_threads; n int; mid bigint;
begin
  select * into t from public.chat_threads where id = p_thread and customer_id = auth.uid() and auth.uid() is not null;
  if t.id is null then raise exception 'Chat no encontrado'; end if;
  if length(btrim(coalesce(p_text, ''))) = 0 then raise exception 'Escribe un mensaje'; end if;
  select count(*) into n from public.chat_messages where thread_id = t.id and dir = 'in' and created_at > now() - interval '1 minute';
  if n >= 15 then raise exception 'Vas muy rápido: espera un momento.'; end if;
  insert into public.chat_messages (shop_id, thread_id, dir, body, reply_to, sender, meta)
    values (t.shop_id, t.id, 'in', left(btrim(p_text), 2000),
      (select id from public.chat_messages where id = p_reply and thread_id = t.id and dir <> 'note'), auth.uid(), '{"account":true}')
    returning id into mid;
  return mid;
end $$;

create or replace function public.nexo_me_read(p_thread uuid) returns boolean
language sql volatile security definer set search_path = public as $$
  update public.chat_threads set cust_unread = 0 where id = p_thread and customer_id = auth.uid() returning true $$;

-- Pasa un chat que empezó en la tienda (sin cuenta) a la cuenta del cliente.
create or replace function public.chat_claim(p_slug text, p_thread uuid, p_token text) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare t public.chat_threads; other uuid; em text;
begin
  if auth.uid() is null then raise exception 'Inicia sesión primero'; end if;
  t := public.nx_chat_thread(p_slug, p_thread, p_token);
  if t.id is null then raise exception 'Chat no encontrado'; end if;
  if t.customer_id = auth.uid() then return t.id; end if;
  if t.customer_id is not null then raise exception 'Este chat ya pertenece a otra cuenta'; end if;
  select id into other from public.chat_threads where shop_id = t.shop_id and customer_id = auth.uid() and channel = 'web';
  if other is not null then
    update public.chat_messages set thread_id = other where thread_id = t.id;
    delete from public.chat_threads where id = t.id;
    return other;
  end if;
  select email into em from auth.users where id = auth.uid();
  -- El token del navegador deja de servir: desde ahora el chat solo se abre con la cuenta.
  update public.chat_threads set customer_id = auth.uid(), secret_hash = null, contact = contact || jsonb_build_object('account', true, 'email', coalesce(em, '')) where id = t.id;
  return t.id;
end $$;

-- ---------- Fotos y archivos (Storage privado) ----------
create or replace function public.nx_try_uuid(t text) returns uuid language plpgsql immutable as $$
begin return t::uuid; exception when others then return null; end $$;

do $$ begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit)
      values ('nexo-media', 'nexo-media', false, 16777216) on conflict (id) do nothing;
    -- El equipo solo lee y sube archivos nuevos: nadie puede borrar ni reemplazar las fotos de un chat.
    execute 'drop policy if exists nexo_media_team on storage.objects';
    execute 'drop policy if exists nexo_media_team_read on storage.objects';
    execute $p$create policy nexo_media_team_read on storage.objects for select to authenticated
      using (bucket_id = 'nexo-media' and public.nx_can_chat(public.nx_try_uuid((storage.foldername(name))[1])))$p$;
    execute 'drop policy if exists nexo_media_team_insert on storage.objects';
    execute $p$create policy nexo_media_team_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'nexo-media' and public.nx_can_chat(public.nx_try_uuid((storage.foldername(name))[1])))$p$;
    execute 'drop policy if exists nexo_media_customer on storage.objects';
    execute $p$create policy nexo_media_customer on storage.objects for select to authenticated
      using (bucket_id = 'nexo-media' and public.nx_my_thread(public.nx_try_uuid((storage.foldername(name))[2]))
        and exists (select 1 from public.chat_threads t where t.id = public.nx_try_uuid((storage.foldername(name))[2]) and t.shop_id = public.nx_try_uuid((storage.foldername(name))[1]) and public.nx_my_thread(t.id)))$p$;
  end if;
end $$;

-- ---------- Realtime: también hilos (no leídos, asignado) y tareas ----------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_threads') then
      execute 'alter publication supabase_realtime add table public.chat_threads'; end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_tasks') then
      execute 'alter publication supabase_realtime add table public.chat_tasks'; end if;
  end if;
end $$;

-- ---------- Claves nuevas: página de Facebook (Messenger/Instagram) e IA ----------
alter table public.shop_secrets drop constraint if exists shop_secrets_name_check;
alter table public.shop_secrets add constraint shop_secrets_name_check check (name in ('brevo_key', 'wompi_integrity', 'wompi_events', 'wa_token', 'wa_app_secret', 'twilio_token', 'fb_page_token', 'ai_key'));

create or replace function public.set_shop_secret(p_shop uuid, p_name text, p_value text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.nx_is_owner(p_shop) then raise exception 'Sin permiso'; end if;
  if p_name not in ('brevo_key', 'wompi_integrity', 'wompi_events', 'wa_token', 'wa_app_secret', 'twilio_token', 'fb_page_token', 'ai_key') then raise exception 'Clave no válida'; end if;
  if coalesce(btrim(p_value), '') = '' then delete from public.shop_secrets where shop_id = p_shop and name = p_name; return false; end if;
  if length(p_value) > 600 then raise exception 'Clave demasiado larga'; end if;
  if p_name = 'wompi_integrity' and btrim(p_value) !~ '^(test|prod)_integrity_[A-Za-z0-9_-]+$' then raise exception 'El secreto de integridad empieza por test_integrity_ o prod_integrity_'; end if;
  if p_name = 'wompi_events' and btrim(p_value) !~ '^(test|prod)_events_[A-Za-z0-9_-]+$' then raise exception 'El secreto de eventos empieza por test_events_ o prod_events_'; end if;
  if p_name = 'wa_app_secret' and btrim(p_value) !~ '^[a-f0-9]{32}$' then raise exception 'La clave secreta de la app de Meta tiene 32 letras y números (a-f, 0-9)'; end if;
  if p_name = 'twilio_token' and btrim(p_value) !~ '^[a-f0-9]{32}$' then raise exception 'El Auth Token de Twilio tiene 32 letras y números (a-f, 0-9)'; end if;
  if p_name = 'ai_key' and btrim(p_value) !~ '^sk-ant-[A-Za-z0-9_-]{20,}$' then raise exception 'La clave de Claude empieza por sk-ant-'; end if;
  insert into public.shop_secrets (shop_id, name, value) values (p_shop, p_name, btrim(p_value))
    on conflict (shop_id, name) do update set value = excluded.value, updated_at = now();
  return true;
end $$;

-- ---------- Permisos ----------
revoke execute on function public.nexo_qr_set(uuid, uuid, text), public.nexo_touch(), public.nexo_wake(), public.nx_new_code() from public, anon, authenticated;
revoke execute on function public.nexo_qr_new(text), public.nexo_qr_poll(uuid, text), public.nexo_qr_info(uuid), public.nexo_my_shops(), public.nexo_shop_by_code(text),
  public.nexo_team(uuid), public.nexo_invite_create(uuid, text, text), public.nexo_invite_info(text), public.nexo_invite_accept(text), public.nexo_invite_revoke(uuid, uuid),
  public.nexo_member_remove(uuid, uuid), public.nexo_me_threads(), public.nexo_me_start(text), public.nexo_me_post(uuid, text, bigint), public.nexo_me_read(uuid),
  public.chat_claim(text, uuid, text), public.nx_can_chat(uuid), public.nx_shop_role(uuid), public.nx_my_thread(uuid) from public, anon;
grant execute on function public.nexo_qr_new(text), public.nexo_qr_poll(uuid, text), public.nexo_shop_by_code(text), public.nexo_invite_info(text) to anon, authenticated;
grant execute on function public.nexo_qr_info(uuid), public.nexo_my_shops(), public.nexo_team(uuid), public.nexo_invite_create(uuid, text, text), public.nexo_invite_accept(text),
  public.nexo_invite_revoke(uuid, uuid), public.nexo_member_remove(uuid, uuid), public.nexo_me_threads(), public.nexo_me_start(text), public.nexo_me_post(uuid, text, bigint),
  public.nexo_me_read(uuid), public.chat_claim(text, uuid, text), public.nx_can_chat(uuid), public.nx_shop_role(uuid), public.nx_my_thread(uuid) to authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.nexo_qr_set(uuid, uuid, text), public.nexo_inbound(uuid, text, text, text, text, text, jsonb), public.nexo_thread_for(uuid, text, text, text) to service_role';
    execute 'grant select on public.nexo_internal, public.nexo_push, public.shop_members, public.nexo_profiles, public.chat_quick to service_role';
    execute 'grant delete on public.nexo_push to service_role';
    execute 'grant select, insert, update on public.chat_threads, public.chat_messages to service_role';
  end if;
end $$;

-- ---------- Solo para la Edge Function (llave de servicio) ----------
create or replace function public.nexo_srv_role(p_shop uuid, p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(case when exists (select 1 from public.shops where id = p_shop and owner_id = p_user) then 'dueño'
    else (select role from public.shop_members where shop_id = p_shop and user_id = p_user) end, '') $$;

create or replace function public.nexo_srv_internal_ok(p_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.nexo_internal where id = 1 and secret = p_key and length(coalesce(p_key, '')) >= 32) $$;

-- Hilo para subir un archivo: visitante web (token) o cliente con cuenta (p_user). Frena abusos.
create or replace function public.nexo_srv_upload_thread(p_slug text, p_thread uuid, p_token text, p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t public.chat_threads; n int;
begin
  if p_user is not null then select * into t from public.chat_threads where id = p_thread and customer_id = p_user;
  else t := public.nx_chat_thread(p_slug, p_thread, p_token); end if;
  if t.id is null then return null; end if;
  select count(*) into n from public.chat_messages where thread_id = t.id and dir = 'in' and meta ? 'media' and created_at > now() - interval '10 minutes';
  if n >= 10 then raise exception 'Enviaste muchos archivos seguidos. Espera unos minutos.'; end if;
  return jsonb_build_object('id', t.id, 'shop_id', t.shop_id, 'channel', t.channel);
end $$;

-- Todo lo que la función necesita saber cuando entra un mensaje (avisos push e IA).
create or replace function public.nexo_srv_event(p_message bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m public.chat_messages; t public.chat_threads; s public.shops; pub jsonb;
begin
  select * into m from public.chat_messages where id = p_message;
  if m.id is null then return null; end if;
  select * into t from public.chat_threads where id = m.thread_id;
  select * into s from public.shops where id = m.shop_id;
  select data into pub from public.shop_public where shop_id = s.id;
  return jsonb_build_object(
    'message', jsonb_build_object('id', m.id, 'dir', m.dir, 'body', m.body, 'meta', m.meta),
    'thread', jsonb_build_object('id', t.id, 'channel', t.channel, 'address', t.address, 'name', t.name, 'assignee', t.assignee, 'last_in_at', t.last_in_at),
    'customer_id', t.customer_id,
    'shop', jsonb_build_object('id', s.id, 'slug', s.slug, 'name', s.name),
    'staff', (select coalesce(jsonb_agg(u), '[]') from (select s.owner_id u union select user_id from public.shop_members where shop_id = s.id) x),
    'human_recent', exists (select 1 from public.chat_messages where thread_id = t.id and dir = 'out' and not coalesce((meta->>'auto')::boolean, false) and created_at > now() - interval '30 minutes'),
    'answered', exists (select 1 from public.chat_messages where thread_id = t.id and id > m.id and dir in ('out', 'bot')),
    'ai_today', (select count(*) from public.chat_messages where thread_id = t.id and meta ? 'ai' and created_at > now() - interval '1 day'),
    'ai_shop_today', (select count(*) from public.chat_messages where shop_id = s.id and meta ? 'ai' and created_at > now() - interval '1 day'),
    -- Las respuestas que calculó el navegador del visitante NO cuentan como de la tienda (no son confiables).
    'history', (select coalesce(jsonb_agg(jsonb_build_object('dir', h.dir, 'body', h.body) order by h.id), '[]') from (select id, dir, body from public.chat_messages where thread_id = t.id and dir <> 'note' and not (dir = 'bot' and coalesce((meta->>'browser')::boolean, false)) and id <= m.id order by id desc limit 14) h),
    'store', jsonb_build_object('name', coalesce(pub->'settings'->>'storeName', s.name), 'url', coalesce(pub->'settings'->>'storeUrl', ''),
      'currency', coalesce(pub->'settings'->>'currency', 'COP'),
      'products', (select coalesce(jsonb_agg(jsonb_build_object('t', p->>'title', 'p', p->>'price', 's', p->>'slug', 'q', p->>'stock', 'd', left(regexp_replace(coalesce(p->>'description', ''), '<[^>]+>', ' ', 'g'), 160))), '[]')
        from (select p from jsonb_array_elements(coalesce(pub->'products', '[]')) p where coalesce(p->>'status', 'active') in ('active', 'activo') limit 80) x)));
end $$;

create or replace function public.nexo_srv_subs(p_users uuid[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'endpoint', endpoint, 'p256dh', p256dh, 'auth', auth)), '[]') from public.nexo_push where user_id = any(p_users) $$;
create or replace function public.nexo_srv_unsub(p_id bigint) returns boolean
language sql volatile security definer set search_path = public as $$ delete from public.nexo_push where id = p_id returning true $$;

create or replace function public.nexo_srv_set_media(p_message bigint, p_media jsonb) returns boolean
language sql volatile security definer set search_path = public as $$
  update public.chat_messages set meta = meta || jsonb_build_object('media', p_media) where id = p_message returning true $$;

-- Envía y guarda un mensaje de la tienda (quién lo envió, respuesta citada y archivo).
create or replace function public.nexo_srv_out(p_shop uuid, p_thread uuid, p_dir text, p_body text, p_ext text, p_status text, p_meta jsonb, p_sender uuid, p_reply bigint) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare r public.chat_messages;
begin
  if p_dir not in ('out', 'bot') then raise exception 'dir'; end if;
  insert into public.chat_messages (shop_id, thread_id, dir, body, ext_id, status, meta, sender, reply_to)
    values (p_shop, p_thread, p_dir, left(coalesce(nullif(btrim(p_body), ''), '📎 Archivo'), 4096), nullif(p_ext, ''), coalesce(p_status, 'ok'), coalesce(p_meta, '{}'), p_sender,
      (select id from public.chat_messages where id = p_reply and thread_id = p_thread))
    returning * into r;
  return to_jsonb(r);
end $$;

-- La IA pidió un asesor: el chat queda «pendiente» y con la etiqueta «asesor».
create or replace function public.nexo_srv_handoff(p_thread uuid) returns boolean
language sql volatile security definer set search_path = public as $$
  update public.chat_threads set status = 'pendiente', tags = case when 'asesor' = any(tags) or cardinality(tags) >= 12 then tags else tags || '{asesor}'::text[] end
  where id = p_thread returning true $$;

create or replace function public.nexo_srv_in_media(p_thread uuid, p_body text, p_media jsonb, p_user uuid) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare t public.chat_threads; mid bigint;
begin
  select * into t from public.chat_threads where id = p_thread;
  insert into public.chat_messages (shop_id, thread_id, dir, body, meta, sender) values (t.shop_id, t.id, 'in', left(coalesce(nullif(btrim(p_body), ''), '📎 Archivo'), 2000), jsonb_build_object('media', p_media), p_user)
    returning id into mid;
  return mid;
end $$;

revoke execute on function public.nexo_srv_role(uuid, uuid), public.nexo_srv_internal_ok(text), public.nexo_srv_upload_thread(text, uuid, text, uuid), public.nexo_srv_event(bigint),
  public.nexo_srv_subs(uuid[]), public.nexo_srv_unsub(bigint), public.nexo_srv_set_media(bigint, jsonb), public.nexo_srv_out(uuid, uuid, text, text, text, text, jsonb, uuid, bigint),
  public.nexo_srv_in_media(uuid, text, jsonb, uuid), public.nexo_srv_handoff(uuid) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.nexo_srv_role(uuid, uuid), public.nexo_srv_internal_ok(text), public.nexo_srv_upload_thread(text, uuid, text, uuid), public.nexo_srv_event(bigint),
      public.nexo_srv_subs(uuid[]), public.nexo_srv_unsub(bigint), public.nexo_srv_set_media(bigint, jsonb), public.nexo_srv_out(uuid, uuid, text, text, text, text, jsonb, uuid, bigint),
      public.nexo_srv_in_media(uuid, text, jsonb, uuid), public.nexo_srv_handoff(uuid) to service_role';
  end if;
end $$;

-- Funciones de disparador: nadie las llama por la API.
revoke execute on function public.nexo_assignee_check(), public.nx_code_lock() from public, anon, authenticated;
alter function public.nx_try_uuid(text) set search_path = public;

-- Claves de avisos push (VAPID): las genera la Edge Function una vez y las guarda aquí (solo la llave de servicio).
alter table public.nexo_internal add column if not exists vapid_public text;
alter table public.nexo_internal add column if not exists vapid_private text;
create or replace function public.nexo_srv_vapid() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('publicKey', vapid_public, 'privateKey', vapid_private) from public.nexo_internal where id = 1 $$;
create or replace function public.nexo_srv_vapid_set(p_public text, p_private text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_public !~ '^[A-Za-z0-9_-]{80,90}$' or p_private !~ '^[A-Za-z0-9_-]{40,45}$' then raise exception 'claves'; end if;
  update public.nexo_internal set vapid_public = p_public, vapid_private = p_private where id = 1 and vapid_public is null;
  return public.nexo_srv_vapid();
end $$;
revoke execute on function public.nexo_srv_vapid(), public.nexo_srv_vapid_set(text, text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.nexo_srv_vapid(), public.nexo_srv_vapid_set(text, text) to service_role';
  end if;
end $$;

-- La base avisa a la Edge Function (avisos push e IA). Cambia el proyecto si usas otro.
-- La URL de las funciones NO va aquí: cada instalación pone la suya (en Nexlora ya está guardada).
-- Mientras falte, nexo_wake no llama a nadie. Para activarlo:
--   insert into public.nexo_settings (key, value) values ('functions_url', 'https://<proyecto>.supabase.co/functions/v1');
