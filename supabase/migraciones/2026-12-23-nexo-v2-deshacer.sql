-- Si ya aplicaste «niveles del equipo», corre antes 2026-12-23-nexo-niveles-deshacer.sql.
-- Deshace 2026-12-23-nexo-v2.sql y deja Nexo como en la v1 (2026-12-22-nexo.sql).
-- BORRA: equipos e invitaciones, perfiles, tareas, respuestas rápidas, avisos push, QR, notas internas,
-- chats de Messenger/Instagram y el código corto de cada tienda. Los chats web, WhatsApp, SMS y correo se quedan.
-- Las fotos subidas quedan en Storage (bucket «nexo-media»): bórralas desde el panel de Supabase si quieres.
-- Toma un respaldo antes (nx_backup).
begin;

drop trigger if exists nexo_wake on public.chat_messages;
drop trigger if exists nexo_touch on public.chat_messages;
drop trigger if exists nexo_assignee_check on public.chat_threads;
drop trigger if exists nx_code_lock on public.shops;

do $$ begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    execute 'drop policy if exists nexo_media_team on storage.objects';
    execute 'drop policy if exists nexo_media_team_read on storage.objects';
    execute 'drop policy if exists nexo_media_team_insert on storage.objects';
    execute 'drop policy if exists nexo_media_customer on storage.objects';
  end if;
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_threads') then
    execute 'alter publication supabase_realtime drop table public.chat_threads'; end if;
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_tasks') then
    execute 'alter publication supabase_realtime drop table public.chat_tasks'; end if;
end $$;

drop policy if exists chat_messages_customer on public.chat_messages;
drop policy if exists chat_threads_owner on public.chat_threads;
drop policy if exists chat_messages_owner on public.chat_messages;

drop table if exists public.chat_tasks, public.chat_quick, public.nexo_push, public.nexo_internal, public.nexo_settings, public.nexo_qr,
  public.shop_invites, public.shop_members, public.nexo_profiles;

-- Funciones nuevas de la v2 y las que la v2 cambió (la v1 de abajo vuelve a crear las suyas).
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = any (array[
      'nexo_assignee_check','nexo_invite_accept','nexo_invite_create','nexo_invite_info','nexo_invite_revoke','nexo_me_post','nexo_me_read',
      'nexo_me_start','nexo_me_threads','nexo_member_remove','nexo_my_shops','nexo_qr_info','nexo_qr_new','nexo_qr_poll','nexo_qr_set',
      'nexo_shop_by_code','nexo_srv_event','nexo_srv_handoff','nexo_srv_in_media','nexo_srv_internal_ok','nexo_srv_out','nexo_srv_role',
      'nexo_srv_set_media','nexo_srv_subs','nexo_srv_unsub','nexo_srv_upload_thread','nexo_team','nexo_touch','nexo_wake','nx_can_chat',
      'nx_code_lock','nx_my_thread','nexo_srv_vapid','nexo_srv_vapid_set','nx_new_code','nx_shop_role','nx_try_uuid','chat_claim','chat_poll','nexo_inbound','nexo_thread_for'])
  loop execute 'drop function if exists ' || f.sig || ' cascade'; end loop;
end $$;

-- Datos que la v1 no entiende
delete from public.chat_messages where dir = 'note';
delete from public.chat_threads where channel in ('messenger', 'instagram');
drop index if exists public.chat_threads_customer;
drop index if exists public.chat_threads_cust;
alter table public.chat_threads drop column if exists status, drop column if exists assignee, drop column if exists tags, drop column if exists pinned,
  drop column if exists customer_id, drop column if exists unread, drop column if exists cust_unread, drop column if exists last_preview;
alter table public.chat_messages drop column if exists sender, drop column if exists reply_to, drop column if exists reaction;
alter table public.chat_threads drop constraint if exists chat_threads_channel_check;
alter table public.chat_threads add constraint chat_threads_channel_check check (channel in ('web', 'whatsapp', 'sms', 'email'));
alter table public.chat_messages drop constraint if exists chat_messages_dir_check;
alter table public.chat_messages add constraint chat_messages_dir_check check (dir in ('in', 'out', 'bot'));
alter table public.shops drop constraint if exists shops_code_check;
drop index if exists public.shops_code;
alter table public.shops drop column if exists code;
delete from public.shop_secrets where name in ('fb_page_token', 'ai_key');

-- ===== Nexo v1 tal cual (2026-12-22-nexo.sql): vuelve a crear funciones, permisos y reglas =====
-- =====================================================================================
-- Nexo · atención al cliente de Nexlora Shop (chat web, WhatsApp oficial, SMS y correo)
-- Se puede correr varias veces. Deshacer: 2026-12-22-nexo-deshacer.sql
--
-- · chat_threads: una conversación por cliente y canal (web, whatsapp, sms, email).
-- · chat_messages: cada mensaje. dir = in (cliente), out (tienda), bot (respuesta automática).
-- · El público solo usa funciones: chat_start / chat_post / chat_poll, con un token secreto
--   por visitante (en la base se guarda solo su SHA-256).
-- · Lo que llega de WhatsApp o SMS lo escribe la Edge Function «nexo» con la llave de servicio
--   (nexo_inbound / nexo_status), después de verificar la firma de Meta o de Twilio.
-- · El dueño lee y responde con RLS; el panel se entera al instante por Realtime.
-- =====================================================================================

create table if not exists public.chat_threads (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  channel text not null check (channel in ('web', 'whatsapp', 'sms', 'email')),
  address text not null default '',            -- celular (solo dígitos) o correo; '' en el chat web
  secret_hash text,                            -- chat web: sha256 del token del visitante
  name text not null default '' check (length(name) <= 80),
  contact jsonb not null default '{}',
  last_in_at timestamptz,                      -- último mensaje del cliente (ventana de 24 h de WhatsApp)
  last_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create unique index if not exists chat_threads_addr on public.chat_threads (shop_id, channel, address) where channel <> 'web';
create index if not exists chat_threads_recent on public.chat_threads (shop_id, last_at desc);

create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  thread_id uuid not null references public.chat_threads(id) on delete cascade,
  dir text not null check (dir in ('in', 'out', 'bot')),
  body text not null check (length(body) between 1 and 4096),
  meta jsonb not null default '{}',
  status text not null default 'ok',           -- out: sent / delivered / read / failed
  ext_id text,                                 -- id del mensaje en WhatsApp o Twilio
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_shop on public.chat_messages (shop_id, id);
create index if not exists chat_messages_thread on public.chat_messages (thread_id, id);
create unique index if not exists chat_messages_ext on public.chat_messages (shop_id, ext_id) where ext_id is not null;

alter table public.chat_threads enable row level security;
alter table public.chat_messages enable row level security;
drop policy if exists chat_threads_owner on public.chat_threads;
create policy chat_threads_owner on public.chat_threads for all to authenticated
  using (public.nx_is_owner(shop_id)) with check (public.nx_is_owner(shop_id));
drop policy if exists chat_messages_owner on public.chat_messages;
create policy chat_messages_owner on public.chat_messages for all to authenticated
  using (public.nx_is_owner(shop_id)) with check (public.nx_is_owner(shop_id) and exists (select 1 from public.chat_threads t where t.id = thread_id and t.shop_id = chat_messages.shop_id));
revoke all on public.chat_threads, public.chat_messages from anon;
grant select, insert, update, delete on public.chat_threads, public.chat_messages to authenticated;

-- El panel recibe cada mensaje al instante (Realtime respeta las reglas de arriba).
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_messages') then
    execute 'alter publication supabase_realtime add table public.chat_messages';
  end if;
end $$;

-- Claves nuevas de los canales (solo escritura, como la de Brevo).
alter table public.shop_secrets drop constraint if exists shop_secrets_name_check;
alter table public.shop_secrets add constraint shop_secrets_name_check check (name in ('brevo_key', 'wompi_integrity', 'wompi_events', 'wa_token', 'wa_app_secret', 'twilio_token'));

create or replace function public.set_shop_secret(p_shop uuid, p_name text, p_value text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.nx_is_owner(p_shop) then raise exception 'Sin permiso'; end if;
  if p_name not in ('brevo_key', 'wompi_integrity', 'wompi_events', 'wa_token', 'wa_app_secret', 'twilio_token') then raise exception 'Clave no válida'; end if;
  if coalesce(btrim(p_value), '') = '' then delete from public.shop_secrets where shop_id = p_shop and name = p_name; return false; end if;
  if length(p_value) > 600 then raise exception 'Clave demasiado larga'; end if;
  if p_name = 'wompi_integrity' and btrim(p_value) !~ '^(test|prod)_integrity_[A-Za-z0-9_-]+$' then raise exception 'El secreto de integridad empieza por test_integrity_ o prod_integrity_'; end if;
  if p_name = 'wompi_events' and btrim(p_value) !~ '^(test|prod)_events_[A-Za-z0-9_-]+$' then raise exception 'El secreto de eventos empieza por test_events_ o prod_events_'; end if;
  if p_name = 'wa_app_secret' and btrim(p_value) !~ '^[a-f0-9]{32}$' then raise exception 'La clave secreta de la app de Meta tiene 32 letras y números (a-f, 0-9)'; end if;
  if p_name = 'twilio_token' and btrim(p_value) !~ '^[a-f0-9]{32}$' then raise exception 'El Auth Token de Twilio tiene 32 letras y números (a-f, 0-9)'; end if;
  insert into public.shop_secrets (shop_id, name, value) values (p_shop, p_name, btrim(p_value))
    on conflict (shop_id, name) do update set value = excluded.value, updated_at = now();
  return true;
end $$;

-- ---------- Público: chat web ----------
create or replace function public.nx_sha(t text) returns text language sql immutable as $$
  select encode(sha256(convert_to(coalesce(t, ''), 'UTF8')), 'hex') $$;

-- Abre una conversación nueva. Devuelve el id y un token que solo conoce el visitante.
create or replace function public.chat_start(p_slug text, p_name text, p_contact jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare s public.shops; n int; tok text; tid uuid; ph text; em text;
begin
  select * into s from public.shops where slug = lower(p_slug);
  if s.id is null then raise exception 'Tienda no encontrada'; end if;
  select count(*) into n from public.chat_threads where shop_id = s.id and channel = 'web' and created_at > now() - interval '10 minutes';
  if n >= 60 then raise exception 'Hay muchos chats abiertos en este momento. Intenta en unos minutos o escríbenos por WhatsApp.'; end if;
  ph := public.nx_phone(p_contact->>'phone'); em := lower(btrim(coalesce(p_contact->>'email', '')));
  tok := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.chat_threads (shop_id, channel, address, secret_hash, name, contact)
    values (s.id, 'web', '', public.nx_sha(tok), left(btrim(coalesce(p_name, '')), 80),
      jsonb_build_object('phone', case when length(ph) >= 10 then ph else '' end, 'email', case when em ~ '^\S+@\S+\.\S+$' then left(em, 120) else '' end,
        'page', left(coalesce(p_contact->>'page', ''), 200)))
    returning id into tid;
  return jsonb_build_object('thread', tid, 'token', tok);
end $$;

create or replace function public.nx_chat_thread(p_slug text, p_thread uuid, p_token text) returns public.chat_threads
language sql stable security definer set search_path = public as $$
  select t.* from public.chat_threads t join public.shops s on s.id = t.shop_id
  where s.slug = lower(p_slug) and t.id = p_thread and t.channel = 'web' and t.secret_hash = public.nx_sha(p_token) and length(coalesce(p_token, '')) >= 32 $$;

-- El visitante escribe. p_bot: respuesta automática que el asistente calculó en su navegador
-- (queda marcada como «bot»; solo la ve ese visitante y el dueño).
create or replace function public.chat_post(p_slug text, p_thread uuid, p_token text, p_text text, p_bot jsonb default null) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare t public.chat_threads; n int; mid bigint; b jsonb;
begin
  t := public.nx_chat_thread(p_slug, p_thread, p_token);
  if t.id is null then raise exception 'Chat no encontrado. Recarga la página.'; end if;
  if length(btrim(coalesce(p_text, ''))) = 0 then raise exception 'Escribe un mensaje'; end if;
  if length(coalesce(p_bot::text, '')) > 6000 then raise exception 'Mensaje demasiado largo'; end if;
  select count(*) into n from public.chat_messages where thread_id = t.id and dir = 'in' and created_at > now() - interval '1 minute';
  if n >= 15 then raise exception 'Vas muy rápido: espera un momento.'; end if;
  insert into public.chat_messages (shop_id, thread_id, dir, body) values (t.shop_id, t.id, 'in', left(btrim(p_text), 2000)) returning id into mid;
  for b in select value from jsonb_array_elements(case when jsonb_typeof(p_bot) = 'array' then p_bot else '[]' end) limit 3 loop
    if length(btrim(coalesce(b->>'text', ''))) > 0 then
      insert into public.chat_messages (shop_id, thread_id, dir, body, meta) values (t.shop_id, t.id, 'bot', left(b->>'text', 2000),
        jsonb_build_object('products', coalesce((select jsonb_agg(left(p #>> '{}', 60)) from (select p from jsonb_array_elements(case when jsonb_typeof(b->'products') = 'array' then b->'products' else '[]' end) p
          where jsonb_typeof(p) = 'string' limit 6) x), '[]'), 'browser', true));
    end if;
  end loop;
  update public.chat_threads set last_in_at = now(), last_at = now() where id = t.id;
  return mid;
end $$;

-- El visitante trae lo nuevo (respuestas del asesor). Nunca devuelve notas internas: no existen aquí.
create or replace function public.chat_poll(p_slug text, p_thread uuid, p_token text, p_after bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t public.chat_threads;
begin
  t := public.nx_chat_thread(p_slug, p_thread, p_token);
  if t.id is null then return null; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'dir', m.dir, 'body', m.body, 'at', m.created_at, 'products', m.meta->'products') order by m.id), '[]')
    from (select * from public.chat_messages where thread_id = t.id and id > coalesce(p_after, 0) order by id limit 200) m);
end $$;

-- ---------- Servidor (Edge Function con llave de servicio): lo que entra por WhatsApp / SMS / correo ----------
create or replace function public.nexo_inbound(p_shop uuid, p_channel text, p_address text, p_name text, p_body text, p_ext text, p_meta jsonb) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare tid uuid; mid bigint;
begin
  if p_channel not in ('whatsapp', 'sms', 'email') then raise exception 'canal'; end if;
  if coalesce(p_address, '') = '' then raise exception 'sin remitente'; end if;
  insert into public.chat_threads as t (shop_id, channel, address, name, last_in_at, last_at)
    values (p_shop, p_channel, left(p_address, 120), left(coalesce(p_name, ''), 80), now(), now())
    on conflict (shop_id, channel, address) where channel <> 'web'
    do update set last_in_at = now(), last_at = now(), name = case when t.name = '' then excluded.name else t.name end
    returning id into tid;
  insert into public.chat_messages (shop_id, thread_id, dir, body, meta, ext_id)
    values (p_shop, tid, 'in', left(coalesce(nullif(btrim(p_body), ''), '[mensaje sin texto]'), 4096), coalesce(p_meta, '{}'), nullif(p_ext, ''))
    on conflict (shop_id, ext_id) where ext_id is not null do nothing
    returning id into mid;
  return mid;
end $$;

-- Estados de entrega (enviado → entregado → leído). Nunca retrocede.
create or replace function public.nexo_status(p_shop uuid, p_ext text, p_status text, p_error text default null) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  update public.chat_messages set status = p_status,
    meta = case when p_error is null then meta else meta || jsonb_build_object('error', left(p_error, 300)) end
  where shop_id = p_shop and ext_id = p_ext
    and (array_position(array['ok', 'sent', 'delivered', 'read'], p_status) > coalesce(array_position(array['ok', 'sent', 'delivered', 'read'], status), 0) or p_status = 'failed');
  return found;
end $$;

-- Hilo para escribirle primero a un cliente (la tienda inicia la conversación).
create or replace function public.nexo_thread_for(p_shop uuid, p_channel text, p_address text, p_name text) returns public.chat_threads
language plpgsql volatile security definer set search_path = public as $$
declare t public.chat_threads;
begin
  if p_channel not in ('whatsapp', 'sms', 'email') or coalesce(p_address, '') = '' then raise exception 'destino'; end if;
  insert into public.chat_threads as x (shop_id, channel, address, name) values (p_shop, p_channel, left(p_address, 120), left(coalesce(p_name, ''), 80))
    on conflict (shop_id, channel, address) where channel <> 'web' do update set name = case when x.name = '' then excluded.name else x.name end
    returning * into t;
  return t;
end $$;
revoke execute on function public.nexo_thread_for(uuid, text, text, text) from public, anon, authenticated;

-- Aviso al celular del dueño (ntfy) cuando un cliente escribe y nadie le ha respondido en 10 min.
create or replace function public.nexo_notify() returns trigger
language plpgsql volatile security definer set search_path = public as $$
declare doc jsonb; topic text; t public.chat_threads; recent int;
begin
  if new.dir <> 'in' then return new; end if;
  select a.data into doc from public.shop_admin a where a.shop_id = new.shop_id;
  topic := doc->'settings'->'notify'->>'ntfyTopic';
  if not coalesce((doc->'settings'->'notify'->>'enabled')::boolean, false) or coalesce(topic, '') = '' then return new; end if;
  select count(*) into recent from public.chat_messages where thread_id = new.thread_id and id < new.id and created_at > now() - interval '10 minutes';
  if recent > 0 then return new; end if;
  select * into t from public.chat_threads where id = new.thread_id;
  begin
    perform net.http_post(url := 'https://ntfy.sh/',
      body := jsonb_build_object('topic', topic, 'title', 'Mensaje nuevo · ' || case t.channel when 'whatsapp' then 'WhatsApp' when 'sms' then 'SMS' when 'email' then 'Correo' else 'Chat de la tienda' end,
        'message', coalesce(nullif(split_part(t.name, ' ', 1), ''), 'Un cliente') || ': ' || left(new.body, 120),
        'tags', jsonb_build_array('speech_balloon'), 'click', coalesce(doc->'settings'->'notify'->>'clickUrl', '')),
      headers := '{"Content-Type": "application/json"}'::jsonb);
  exception when others then null; -- el aviso nunca bloquea el mensaje
  end;
  return new;
end $$;
drop trigger if exists nexo_notify on public.chat_messages;
create trigger nexo_notify after insert on public.chat_messages for each row execute function public.nexo_notify();

revoke execute on function public.chat_start(text, text, jsonb), public.chat_post(text, uuid, text, text, jsonb), public.chat_poll(text, uuid, text, bigint),
  public.nx_chat_thread(text, uuid, text), public.nexo_inbound(uuid, text, text, text, text, text, jsonb), public.nexo_status(uuid, text, text, text), public.nexo_notify() from public, anon, authenticated;
grant execute on function public.chat_start(text, text, jsonb), public.chat_post(text, uuid, text, text, jsonb), public.chat_poll(text, uuid, text, bigint) to anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.nexo_inbound(uuid, text, text, text, text, text, jsonb), public.nexo_status(uuid, text, text, text), public.nexo_thread_for(uuid, text, text, text) to service_role';
    execute 'grant select on public.shops, public.shop_admin, public.shop_secrets, public.chat_threads, public.chat_messages to service_role';
    execute 'grant insert, update on public.chat_threads, public.chat_messages to service_role';
  end if;
end $$;

commit;
