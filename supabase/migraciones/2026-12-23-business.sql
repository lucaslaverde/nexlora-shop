-- =====================================================================================
-- Nexlora Business · contactos únicos, embudo de ventas, notas, publicaciones y estadísticas
-- Se puede correr varias veces. Deshacer: 2026-12-23-business-deshacer.sql
--
-- · biz_contacts: una persona, aunque escriba por varios canales. Solo se une sola por datos que
--   el canal VERIFICA (número de WhatsApp, cuenta de Nexo, id de Instagram/Messenger). Lo que la
--   persona «dice ser» (chat web, SMS, correo) queda en `claimed` y nunca une contactos solo.
-- · biz_contact_threads: qué chats son de cada contacto.
-- · biz_deals: oportunidades del embudo. biz_notes: notas internas del contacto.
-- · biz_posts: calendario de publicaciones. biz_settings: etapas, plan y redes (sin claves).
-- · Niveles: lector 1 ve; asesor 2 edita contactos, notas y oportunidades; supervisor 3 publica,
--   une contactos y ve estadísticas; admin 4 cambia ajustes y borra contactos.
-- =====================================================================================

create table if not exists public.biz_contacts (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null default '' check (length(name) <= 80),
  phones text[] not null default '{}',          -- confirmados (canal verificado o escritos por el equipo)
  emails text[] not null default '{}',
  keys text[] not null default '{}',            -- identidades para unir chats: tel:573001234567, mail:x@y.co, uid:…, ig:…, fb:…, ns:…
  verified text[] not null default '{}',        -- solo el servidor: celulares/correos que el canal verificó o el equipo confirmó (tel:…, mail:…)
  claimed jsonb not null default '{}',          -- lo que la persona dijo y nadie verificó: {phones:[], emails:[]}
  tags text[] not null default '{}',
  stage text not null default 'nuevo' check (length(stage) between 1 and 40),
  owner uuid references auth.users(id) on delete set null,
  source text not null default '' check (length(source) <= 40),
  city text not null default '' check (length(city) <= 60),
  merged_into uuid references public.biz_contacts(id) on delete set null,
  last_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists biz_contacts_shop on public.biz_contacts (shop_id, last_at desc);
create index if not exists biz_contacts_keys on public.biz_contacts using gin (keys);

create table if not exists public.biz_contact_threads (
  thread_id uuid primary key references public.chat_threads(id) on delete cascade,
  contact_id uuid not null references public.biz_contacts(id) on delete cascade,
  shop_id uuid not null references public.shops(id) on delete cascade
);
create index if not exists biz_contact_threads_contact on public.biz_contact_threads (contact_id);

create table if not exists public.biz_deals (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  contact_id uuid references public.biz_contacts(id) on delete cascade,
  title text not null check (length(title) between 1 and 120),
  value numeric not null default 0 check (value >= 0 and value < 1e12),
  stage text not null default 'nuevo' check (length(stage) between 1 and 40),
  owner uuid references auth.users(id) on delete set null,
  close_on date,
  pos double precision not null default 0,
  won_at timestamptz,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists biz_deals_shop on public.biz_deals (shop_id, stage, pos);

create table if not exists public.biz_notes (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  contact_id uuid not null references public.biz_contacts(id) on delete cascade,
  body text not null check (length(body) between 1 and 4000),
  by_user uuid default auth.uid() references auth.users(id) on delete set null,
  by_name text not null default '' check (length(by_name) <= 60),
  created_at timestamptz not null default now()
);
create index if not exists biz_notes_contact on public.biz_notes (contact_id, created_at desc);

create table if not exists public.biz_posts (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  body text not null default '' check (length(body) <= 5000),
  media jsonb not null default '[]',            -- [{url, mime}] fotos públicas
  networks text[] not null default '{nexsocial}' check (networks <@ array['nexsocial', 'instagram', 'facebook']::text[]),
  scheduled_at timestamptz,
  status text not null default 'borrador' check (status in ('borrador', 'programada', 'publicando', 'publicada', 'fallida')),
  results jsonb not null default '{}',          -- por red: {id, url, error, at, likes, comments, reach}
  tries int not null default 0,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status = 'borrador' or scheduled_at is not null),
  check (status = 'borrador' or length(btrim(body)) > 0 or jsonb_array_length(media) > 0)
);
create index if not exists biz_posts_due on public.biz_posts (status, scheduled_at);
create index if not exists biz_posts_shop on public.biz_posts (shop_id, scheduled_at);

create table if not exists public.biz_settings (
  shop_id uuid primary key references public.shops(id) on delete cascade,
  stages jsonb not null default '[{"id":"nuevo","name":"Nuevo"},{"id":"interesado","name":"Interesado"},{"id":"cotizado","name":"Cotizado"},{"id":"ganado","name":"Ganado","won":true},{"id":"perdido","name":"Perdido","lost":true}]',
  social jsonb not null default '{}',           -- datos públicos de las redes conectadas (nunca claves)
  goals jsonb not null default '{}',            -- metas: {ventasMes, respuestaMin}
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(stages) = 'array' and jsonb_array_length(stages) between 2 and 12)
);

-- ---------- Identidades ----------
-- Celular en formato internacional con «+». Si ya trae «+» o «00» (WhatsApp, números de otro país), se deja tal cual;
-- solo un celular colombiano escrito a mano (10 dígitos que empiezan por 3) recibe el +57. Así +57 300… y +354 6…
-- nunca se confunden, y normalizar dos veces da lo mismo.
create or replace function public.biz_norm_phone(t text) returns text language sql immutable as $$
  select case when intl and length(d) between 8 and 15 then '+' || d
              when not intl and d ~ '^3\d{9}$' then '+57' || d
              when not intl and d ~ '^57\d{10}$' then '+' || d
              else null end
  from (select btrim(coalesce(t, '')) ~ '^(\+|00)' intl, regexp_replace(regexp_replace(btrim(coalesce(t, '')), '^00', ''), '\D', '', 'g') d) q $$;
-- Últimos 10 dígitos: solo para sugerir posibles duplicados, nunca para unir solos.
create or replace function public.biz_tail(t text) returns text language sql immutable as $$ select right(regexp_replace(coalesce(t, ''), '\D', '', 'g'), 10) $$;
create or replace function public.biz_norm_email(t text) returns text language sql immutable as $$
  select case when lower(btrim(coalesce(t, ''))) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then lower(btrim(t)) else null end $$;

-- Al guardar un contacto: limpia celulares y correos y recalcula sus identidades tel:/mail:.
create or replace function public.biz_contact_keys() returns trigger
language plpgsql set search_path = public as $$
begin
  new.phones := coalesce((select array_agg(distinct p) from (select public.biz_norm_phone(x) p from unnest(new.phones) x) q where p is not null), '{}');
  new.emails := coalesce((select array_agg(distinct e) from (select public.biz_norm_email(x) e from unnest(new.emails) x) q where e is not null), '{}');
  new.tags := coalesce((select array_agg(distinct t) from (select left(lower(btrim(x)), 30) t from unnest(new.tags) x) q where t <> ''), '{}');
  if array_length(new.phones, 1) > 10 or array_length(new.emails, 1) > 10 or array_length(new.tags, 1) > 30 then raise exception 'Demasiados datos en un contacto'; end if;
  -- Lo verificado solo vale mientras el dato siga en el contacto.
  new.verified := coalesce((select array_agg(distinct v) from unnest(new.verified) v where ('tel:' || public.biz_norm_phone(substr(v, 5))) = v and substr(v, 5) = any(new.phones)
    or (v like 'mail:%' and substr(v, 6) = any(new.emails))), '{}');
  new.keys := coalesce((select array_agg(distinct k) from (
      select k from unnest(new.keys) k where k !~ '^(tel|mail):'
      union all select 'tel:' || p from unnest(new.phones) p
      union all select 'mail:' || e from unnest(new.emails) e) q), '{}');
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists biz_contact_keys on public.biz_contacts;
create trigger biz_contact_keys before insert or update on public.biz_contacts for each row execute function public.biz_contact_keys();

-- Identidades verificadas de un chat (solo lo que el canal garantiza).
create or replace function public.biz_thread_keys(t public.chat_threads) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare k text[] := '{}'; em text;
begin
  -- WhatsApp entrega el número completo con indicativo (sin «+»): se usa tal cual. Solo cuenta como verificado
  -- cuando la persona ya escribió desde ese número (un chat que inició la tienda puede ser a cualquier número).
  if t.channel = 'whatsapp' and t.last_in_at is not null and public.biz_norm_phone('+' || t.address) is not null then k := k || ('tel:' || public.biz_norm_phone('+' || t.address)); end if;
  if t.channel = 'instagram' and t.address <> '' then k := k || ('ig:' || t.address); end if;
  if t.channel = 'messenger' and t.address <> '' then k := k || ('fb:' || t.address); end if;
  if t.channel = 'nexsocial' and t.address <> '' then k := k || ('ns:' || t.address); end if;
  if t.customer_id is not null then
    k := k || ('uid:' || t.customer_id::text);
    select public.biz_norm_email(email) into em from auth.users where id = t.customer_id and email_confirmed_at is not null; -- correo confirmado por la cuenta
    if em is not null then k := k || ('mail:' || em); end if;
  end if;
  return k;
end $$;

-- Une (o crea) el contacto de un chat. Nunca hace fallar a Nexo: si algo sale mal, solo no se une.
create or replace function public.biz_link_thread(t public.chat_threads) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare cid uuid; k text[]; ph text; em text; nm text; cl jsonb;
begin
  k := public.biz_thread_keys(t);
  ph := case when t.channel = 'whatsapp' and t.last_in_at is not null then public.biz_norm_phone('+' || t.address) end;
  select public.biz_norm_email(email) into em from auth.users where id = t.customer_id and email_confirmed_at is not null;
  select contact_id into cid from public.biz_contact_threads where thread_id = t.id;
  if cid is not null then
    -- Puede llegar una identidad nueva (p. ej. el cliente inició sesión): se suma, sin unir con otros.
    update public.biz_contacts set keys = (select coalesce(array_agg(distinct x), '{}') from unnest(keys || k) x),
      phones = case when ph is null or ph = any(phones) then phones else phones || ph end,
      emails = case when em is null or em = any(emails) then emails else emails || em end,
      verified = (select coalesce(array_agg(distinct x), '{}') from unnest(verified || array(select x from unnest(k) x where x ~ '^(tel|mail):')) x),
      last_at = greatest(last_at, t.last_at), name = case when name = '' then left(t.name, 80) else name end
      where id = cid and (not keys @> k or not verified @> array(select x from unnest(k) x where x ~ '^(tel|mail):') or last_at < t.last_at or name = '');
    return cid;
  end if;
  if array_length(k, 1) > 0 then
    select id into cid from public.biz_contacts where shop_id = t.shop_id and merged_into is null and keys && k order by created_at limit 1;
  end if;
  if cid is null then
    nm := left(coalesce(nullif(btrim(t.name), ''), nullif(btrim(t.contact->>'name'), ''),
      case when t.channel = 'email' then split_part(t.address, '@', 1) when t.channel in ('whatsapp', 'sms') then '+' || t.address else 'Visitante' end), 80);
    cl := jsonb_build_object(
      'phones', to_jsonb(array_remove(array[case when t.channel = 'sms' or (t.channel = 'whatsapp' and t.last_in_at is null) then public.biz_norm_phone('+' || t.address) end, public.biz_norm_phone(t.contact->>'phone')], null)),
      'emails', to_jsonb(array_remove(array[case when t.channel = 'email' then public.biz_norm_email(t.address) end, public.biz_norm_email(t.contact->>'email')], null)));
    insert into public.biz_contacts (shop_id, name, phones, emails, keys, verified, claimed, source, last_at)
      values (t.shop_id, nm, array_remove(array[ph], null), array_remove(array[em], null), k, array(select x from unnest(k) x where x ~ '^(tel|mail):'), cl, t.channel, t.last_at)
      returning id into cid;
  else
    update public.biz_contacts set keys = (select coalesce(array_agg(distinct x), '{}') from unnest(keys || k) x),
      phones = case when ph is null or ph = any(phones) then phones else phones || ph end,
      emails = case when em is null or em = any(emails) then emails else emails || em end,
      verified = (select coalesce(array_agg(distinct x), '{}') from unnest(verified || array(select x from unnest(k) x where x ~ '^(tel|mail):')) x),
      last_at = greatest(last_at, t.last_at) where id = cid;
  end if;
  insert into public.biz_contact_threads (thread_id, contact_id, shop_id) values (t.id, cid, t.shop_id) on conflict (thread_id) do nothing;
  return cid;
exception when others then
  raise warning 'biz_link_thread: %', sqlerrm;
  return null;
end $$;
revoke execute on function public.biz_link_thread(public.chat_threads) from public, anon, authenticated;
revoke execute on function public.biz_thread_keys(public.chat_threads) from public, anon, authenticated;

create or replace function public.biz_on_thread() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.customer_id is distinct from old.customer_id or (old.last_in_at is null and new.last_in_at is not null) or new.name is distinct from old.name
     or new.contact is distinct from old.contact or new.last_at > old.last_at + interval '1 minute' then
    perform public.biz_link_thread(new);
  end if;
  return new;
end $$;
drop trigger if exists biz_on_thread on public.chat_threads;
create trigger biz_on_thread after insert or update on public.chat_threads for each row execute function public.biz_on_thread();

-- ---------- Permisos ----------
alter table public.biz_contacts enable row level security;
alter table public.biz_contact_threads enable row level security;
alter table public.biz_deals enable row level security;
alter table public.biz_notes enable row level security;
alter table public.biz_posts enable row level security;
alter table public.biz_settings enable row level security;
revoke all on public.biz_contacts, public.biz_contact_threads, public.biz_deals, public.biz_notes, public.biz_posts, public.biz_settings from anon, authenticated;

drop policy if exists biz_contacts_read on public.biz_contacts;
drop policy if exists biz_contacts_add on public.biz_contacts;
drop policy if exists biz_contacts_edit on public.biz_contacts;
drop policy if exists biz_contacts_del on public.biz_contacts;
create policy biz_contacts_read on public.biz_contacts for select to authenticated using (public.nx_shop_rank(shop_id) >= 1);
create policy biz_contacts_add on public.biz_contacts for insert to authenticated with check (public.nx_shop_rank(shop_id) >= 2 and merged_into is null);
create policy biz_contacts_edit on public.biz_contacts for update to authenticated using (public.nx_shop_rank(shop_id) >= 2) with check (public.nx_shop_rank(shop_id) >= 2);
create policy biz_contacts_del on public.biz_contacts for delete to authenticated using (public.nx_shop_rank(shop_id) >= 4);
-- El equipo edita nombre, datos, etiquetas, etapa y responsable; las identidades y uniones solo las cambia el servidor.
grant select, delete on public.biz_contacts to authenticated;
grant insert (shop_id, name, phones, emails, tags, stage, owner, source, city) on public.biz_contacts to authenticated;
grant update (name, phones, emails, tags, stage, owner, city) on public.biz_contacts to authenticated;

drop policy if exists biz_ct_read on public.biz_contact_threads;
create policy biz_ct_read on public.biz_contact_threads for select to authenticated using (public.nx_shop_rank(shop_id) >= 1);
grant select on public.biz_contact_threads to authenticated;

drop policy if exists biz_deals_read on public.biz_deals;
drop policy if exists biz_deals_add on public.biz_deals;
drop policy if exists biz_deals_edit on public.biz_deals;
drop policy if exists biz_deals_del on public.biz_deals;
create policy biz_deals_read on public.biz_deals for select to authenticated using (public.nx_shop_rank(shop_id) >= 1);
create policy biz_deals_add on public.biz_deals for insert to authenticated with check (public.nx_shop_rank(shop_id) >= 2
  and (contact_id is null or exists (select 1 from public.biz_contacts c where c.id = contact_id and c.shop_id = biz_deals.shop_id)));
create policy biz_deals_edit on public.biz_deals for update to authenticated using (public.nx_shop_rank(shop_id) >= 2) with check (public.nx_shop_rank(shop_id) >= 2
  and (contact_id is null or exists (select 1 from public.biz_contacts c where c.id = contact_id and c.shop_id = biz_deals.shop_id)));
create policy biz_deals_del on public.biz_deals for delete to authenticated using (public.nx_shop_rank(shop_id) >= 3 or (public.nx_shop_rank(shop_id) >= 2 and created_by = auth.uid()));
grant select, delete on public.biz_deals to authenticated;
grant insert (shop_id, contact_id, title, value, stage, owner, close_on, pos) on public.biz_deals to authenticated;
grant update (contact_id, title, value, stage, owner, close_on, pos, won_at) on public.biz_deals to authenticated;

drop policy if exists biz_notes_read on public.biz_notes;
drop policy if exists biz_notes_add on public.biz_notes;
drop policy if exists biz_notes_del on public.biz_notes;
create policy biz_notes_read on public.biz_notes for select to authenticated using (public.nx_shop_rank(shop_id) >= 1);
create policy biz_notes_add on public.biz_notes for insert to authenticated with check (public.nx_shop_rank(shop_id) >= 2 and by_user = auth.uid()
  and exists (select 1 from public.biz_contacts c where c.id = contact_id and c.shop_id = biz_notes.shop_id));
create policy biz_notes_del on public.biz_notes for delete to authenticated using (public.nx_shop_rank(shop_id) >= 3 or (public.nx_shop_rank(shop_id) >= 2 and by_user = auth.uid()));
grant select, delete on public.biz_notes to authenticated;
grant insert (shop_id, contact_id, body, by_user) on public.biz_notes to authenticated;
-- El autor lo pone el servidor (nadie firma una nota con otro nombre).
create or replace function public.biz_note_author() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    new.by_user := auth.uid();
    new.by_name := left(coalesce(nullif((select name from public.shop_members where shop_id = new.shop_id and user_id = auth.uid()), ''),
      nullif((select name from public.nexo_profiles where user_id = auth.uid()), ''), case when public.nx_shop_role(new.shop_id) = 'dueño' then 'Dueño' else 'Equipo' end), 60);
  end if;
  return new;
end $$;
drop trigger if exists biz_note_author on public.biz_notes;
create trigger biz_note_author before insert on public.biz_notes for each row execute function public.biz_note_author();

drop policy if exists biz_posts_read on public.biz_posts;
drop policy if exists biz_posts_add on public.biz_posts;
drop policy if exists biz_posts_edit on public.biz_posts;
drop policy if exists biz_posts_del on public.biz_posts;
create policy biz_posts_read on public.biz_posts for select to authenticated using (public.nx_shop_rank(shop_id) >= 1);
create policy biz_posts_add on public.biz_posts for insert to authenticated with check (public.nx_shop_rank(shop_id) >= 3 and status in ('borrador', 'programada'));
-- Una publicación ya publicada (o publicándose) no se edita desde el navegador: el resultado lo escribe el servidor.
create policy biz_posts_edit on public.biz_posts for update to authenticated using (public.nx_shop_rank(shop_id) >= 3 and status in ('borrador', 'programada', 'fallida'))
  with check (public.nx_shop_rank(shop_id) >= 3 and status in ('borrador', 'programada'));
create policy biz_posts_del on public.biz_posts for delete to authenticated using (public.nx_shop_rank(shop_id) >= 3 and status <> 'publicando');
grant select, delete on public.biz_posts to authenticated;
grant insert (shop_id, body, media, networks, scheduled_at, status) on public.biz_posts to authenticated;
grant update (body, media, networks, scheduled_at, status) on public.biz_posts to authenticated;

drop policy if exists biz_settings_read on public.biz_settings;
drop policy if exists biz_settings_add on public.biz_settings;
drop policy if exists biz_settings_edit on public.biz_settings;
create policy biz_settings_read on public.biz_settings for select to authenticated using (public.nx_shop_rank(shop_id) >= 1);
create policy biz_settings_add on public.biz_settings for insert to authenticated with check (public.nx_shop_rank(shop_id) >= 4);
create policy biz_settings_edit on public.biz_settings for update to authenticated using (public.nx_shop_rank(shop_id) >= 4) with check (public.nx_shop_rank(shop_id) >= 4);
grant select on public.biz_settings to authenticated;
grant insert (shop_id, stages, goals) on public.biz_settings to authenticated;
grant update (stages, goals, updated_at) on public.biz_settings to authenticated;

-- Al ganar una oportunidad se anota la fecha (para las estadísticas); al salir de «ganado» se quita.
create or replace function public.biz_deal_touch() returns trigger
language plpgsql security definer set search_path = public as $$
declare won boolean;
begin
  select coalesce((select (x->>'won')::boolean from public.biz_settings s, jsonb_array_elements(s.stages) x where s.shop_id = new.shop_id and x->>'id' = new.stage), new.stage = 'ganado') into won;
  new.won_at := case when coalesce(won, false) then coalesce(case when tg_op = 'UPDATE' then old.won_at end, now()) else null end;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists biz_deal_touch on public.biz_deals;
create trigger biz_deal_touch before insert or update on public.biz_deals for each row execute function public.biz_deal_touch();

create or replace function public.biz_post_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and new.status = 'programada' and old.status = 'fallida' then new.tries := 0; new.results := '{}'; end if;
  return new;
end $$;
drop trigger if exists biz_post_touch on public.biz_posts;
create trigger biz_post_touch before insert or update on public.biz_posts for each row execute function public.biz_post_touch();

-- ---------- Funciones para la app ----------
-- Pedidos de la tienda de un contacto (solo por celulares y correos confirmados).
create or replace function public.biz_contact_orders(p_contact uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c public.biz_contacts;
begin
  select * into c from public.biz_contacts where id = p_contact;
  if c.id is null or public.nx_shop_rank(c.shop_id) < 2 then raise exception 'Sin permiso'; end if;
  -- Un asesor ve pedidos solo por datos verificados (del canal o confirmados); un supervisor o más, también por lo que el equipo escribió.
  if public.nx_shop_rank(c.shop_id) < 3 then
    c.phones := array(select substr(v, 5) from unnest(c.verified) v where v like 'tel:%');
    c.emails := array(select substr(v, 6) from unnest(c.verified) v where v like 'mail:%');
  end if;
  return coalesce((select jsonb_agg(o order by o->>'createdAt' desc) from (
    select jsonb_build_object('id', r.id, 'number', r.data->'number', 'total', r.data->'total', 'payment', r.data->>'payment', 'fulfillment', r.data->>'fulfillment',
      'createdAt', r.data->>'createdAt', 'items', (select coalesce(sum((i->>'qty')::int), 0) from jsonb_array_elements(coalesce(r.data->'items', '[]')) i),
      'title', (select string_agg(i->>'title', ', ') from (select i from jsonb_array_elements(coalesce(r.data->'items', '[]')) i limit 3) q)) o
    from public.records r
    where r.shop_id = c.shop_id and r.kind = 'orders'
      and ((public.biz_norm_phone(r.data->'customer'->>'phone') is not null and public.biz_norm_phone(r.data->'customer'->>'phone') = any(c.phones))
        or (public.biz_norm_email(r.data->'customer'->>'email') is not null and public.biz_norm_email(r.data->'customer'->>'email') = any(c.emails)))
    order by r.created_at desc limit 50) q), '[]');
end $$;

-- Posibles duplicados: mismo celular o correo (confirmado o dicho) o mismo nombre.
create or replace function public.biz_duplicates(p_contact uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c public.biz_contacts; ph text[]; em text[];
begin
  select * into c from public.biz_contacts where id = p_contact;
  if c.id is null or public.nx_shop_rank(c.shop_id) < 2 then raise exception 'Sin permiso'; end if;
  ph := array(select public.biz_tail(x) from unnest(c.phones || coalesce(array(select jsonb_array_elements_text(c.claimed->'phones')), '{}')) x);
  em := c.emails || coalesce(array(select jsonb_array_elements_text(c.claimed->'emails')), '{}');
  return coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'source', o.source, 'phones', o.phones, 'emails', o.emails,
      'why', case when array(select public.biz_tail(x) from unnest(o.phones || coalesce(array(select jsonb_array_elements_text(o.claimed->'phones')), '{}')) x) && ph then 'mismo celular'
                  when o.emails && em or coalesce(array(select jsonb_array_elements_text(o.claimed->'emails')), '{}') && em then 'mismo correo' else 'mismo nombre' end))
    from (select * from public.biz_contacts o where o.shop_id = c.shop_id and o.id <> c.id and o.merged_into is null and (
      array(select public.biz_tail(x) from unnest(o.phones || coalesce(array(select jsonb_array_elements_text(o.claimed->'phones')), '{}')) x) && ph or o.emails && em
      or coalesce(array(select jsonb_array_elements_text(o.claimed->'emails')), '{}') && em
      or (length(btrim(c.name)) >= 4 and lower(btrim(o.name)) = lower(btrim(c.name)) and c.name !~* '^(visitante|\+)')) limit 5) o), '[]');
end $$;

-- Unir dos contactos (supervisor o más): todo pasa al que se queda; el otro queda marcado como unido.
create or replace function public.biz_merge(p_keep uuid, p_drop uuid) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare a public.biz_contacts; b public.biz_contacts;
begin
  select * into a from public.biz_contacts where id = p_keep for update;
  select * into b from public.biz_contacts where id = p_drop for update;
  if a.id is null or b.id is null or a.id = b.id or a.shop_id <> b.shop_id then raise exception 'Contactos no válidos'; end if;
  if public.nx_shop_rank(a.shop_id) < 3 then raise exception 'Solo un supervisor, administrador o el dueño puede unir contactos'; end if;
  if a.merged_into is not null or b.merged_into is not null then raise exception 'Uno de los contactos ya estaba unido a otro'; end if;
  update public.biz_contact_threads set contact_id = a.id where contact_id = b.id;
  update public.biz_deals set contact_id = a.id where contact_id = b.id;
  update public.biz_notes set contact_id = a.id where contact_id = b.id;
  update public.biz_contacts set
    name = case when a.name = '' or a.name ~* '^(visitante|\+)' then coalesce(nullif(b.name, ''), a.name) else a.name end,
    phones = (select coalesce(array_agg(distinct x), '{}') from unnest(a.phones || b.phones) x),
    emails = (select coalesce(array_agg(distinct x), '{}') from unnest(a.emails || b.emails) x),
    keys = (select coalesce(array_agg(distinct x), '{}') from unnest(a.keys || b.keys) x),
    verified = (select coalesce(array_agg(distinct x), '{}') from unnest(a.verified || b.verified) x),
    tags = (select coalesce(array_agg(distinct x), '{}') from unnest(a.tags || b.tags) x),
    claimed = jsonb_build_object(
      'phones', (select coalesce(jsonb_agg(distinct x), '[]') from (select jsonb_array_elements_text(coalesce(a.claimed->'phones', '[]') || coalesce(b.claimed->'phones', '[]')) x) q),
      'emails', (select coalesce(jsonb_agg(distinct x), '[]') from (select jsonb_array_elements_text(coalesce(a.claimed->'emails', '[]') || coalesce(b.claimed->'emails', '[]')) x) q)),
    owner = coalesce(a.owner, b.owner), city = case when a.city = '' then b.city else a.city end,
    last_at = greatest(a.last_at, b.last_at), created_at = least(a.created_at, b.created_at)
  where id = a.id;
  update public.biz_contacts set merged_into = a.id, keys = '{}', verified = '{}', phones = '{}', emails = '{}' where id = b.id;
  return a.id;
end $$;

-- Pasar un dato que la persona «dijo» a confirmado (supervisor o más), p. ej. después de llamarla.
create or replace function public.biz_confirm(p_contact uuid, p_kind text, p_value text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare c public.biz_contacts; v text;
begin
  select * into c from public.biz_contacts where id = p_contact for update;
  -- Confirmar da acceso a los pedidos de ese dato: solo supervisor o más (después de comprobarlo, p. ej. llamando).
  if c.id is null or public.nx_shop_rank(c.shop_id) < 3 then raise exception 'Solo un supervisor, administrador o el dueño confirma datos'; end if;
  if p_kind = 'phone' then v := public.biz_norm_phone(p_value);
    if v is null or not (c.claimed->'phones') ? v then raise exception 'Ese celular no está por confirmar'; end if;
    update public.biz_contacts set phones = phones || v, verified = verified || ('tel:' || v), claimed = jsonb_set(claimed, '{phones}', (claimed->'phones') - v) where id = c.id;
  elsif p_kind = 'email' then v := public.biz_norm_email(p_value);
    if v is null or not (c.claimed->'emails') ? v then raise exception 'Ese correo no está por confirmar'; end if;
    update public.biz_contacts set emails = emails || v, verified = verified || ('mail:' || v), claimed = jsonb_set(claimed, '{emails}', (claimed->'emails') - v) where id = c.id;
  else raise exception 'Tipo no válido'; end if;
  return true;
end $$;

-- Traer clientes del CRM del panel (solo el dueño). Lo que dijeron en la tienda entra como «dice ser» (claimed):
-- no une chats ni muestra pedidos hasta que un supervisor lo confirme.
create or replace function public.biz_import(p_shop uuid, p_rows jsonb) returns int
language plpgsql volatile security definer set search_path = public as $$
declare r jsonb; n int := 0; ph text; em text;
begin
  if public.nx_shop_rank(p_shop) < 5 then raise exception 'Solo el dueño trae clientes del panel'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 5000 then raise exception 'Lista no válida (máximo 5000)'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    begin
      ph := public.biz_norm_phone(r->>'phone'); em := public.biz_norm_email(r->>'email');
      insert into public.biz_contacts (shop_id, name, tags, city, source, claimed)
      values (p_shop, left(coalesce(nullif(trim(r->>'name'), ''), split_part(em, '@', 1), ph, 'Cliente'), 80),
        coalesce(array(select left(x, 40) from jsonb_array_elements_text(case when jsonb_typeof(r->'tags') = 'array' then r->'tags' else '[]' end) x limit 20), '{}'),
        left(coalesce(r->>'city', ''), 60), 'panel',
        jsonb_build_object('phones', case when ph is null then '[]'::jsonb else jsonb_build_array(ph) end,
                           'emails', case when em is null then '[]'::jsonb else jsonb_build_array(em) end));
      n := n + 1;
    exception when others then null; -- dato inválido: se salta
    end;
  end loop;
  return n;
end $$;

-- Estadísticas del negocio (supervisor o más). p_days: 1 a 366.
create or replace function public.biz_stats(p_shop uuid, p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare since timestamptz; d int := least(greatest(coalesce(p_days, 30), 1), 366); wa jsonb; lim int; month0 timestamptz; out jsonb;
begin
  if public.nx_shop_rank(p_shop) < 3 then raise exception 'Las estadísticas son para supervisores, administradores y el dueño'; end if;
  since := date_trunc('day', now()) - make_interval(days => d - 1);
  month0 := date_trunc('month', now() at time zone 'utc') at time zone 'utc';
  select a.data->'settings'->'nexo'->'whatsapp' into wa from public.shop_admin a where a.shop_id = p_shop;
  lim := least(100000, greatest(1, coalesce(nullif(wa->>'freeLimit', '')::numeric::int, 1000)));
  with o as (
    select r.data, (r.data->>'createdAt')::timestamptz at_, coalesce((r.data->>'total')::numeric, 0) total,
      (r.data->>'payment') in ('pagado', 'pagada', 'paid') or exists (select 1 from public.payments y where y.shop_id = p_shop and y.order_id = r.id and y.status = 'APPROVED') paid
    from public.records r where r.shop_id = p_shop and r.kind = 'orders'
      and (r.data->>'createdAt')::timestamptz >= since and coalesce(r.data->>'payment', '') not in ('cancelado', 'reembolsado')
  ), m as (
    select cm.*, t.channel from public.chat_messages cm join public.chat_threads t on t.id = cm.thread_id
    where cm.shop_id = p_shop and cm.created_at >= since and cm.dir in ('in', 'out', 'bot')
  ), turns as ( -- primer mensaje de cada turno del cliente y la primera respuesta humana después
    select x.thread_id, x.created_at, (select row(y.created_at, y.sender)::text from public.chat_messages y where y.thread_id = x.thread_id and y.id > x.id and y.dir = 'out' and y.sender is not null order by y.id limit 1) ans
    from (select cm.*, lag(cm.dir) over (partition by cm.thread_id order by cm.id) prev from public.chat_messages cm where cm.shop_id = p_shop and cm.created_at >= since and cm.dir in ('in', 'out')) x
    where x.dir = 'in' and (x.prev is null or x.prev = 'out')
  ), resp as (
    select (split_part(trim(both '()' from ans), ',', 2))::uuid who,
      extract(epoch from ((trim(both '"' from split_part(trim(both '()' from ans), ',', 1)))::timestamptz - created_at)) / 60 mins
    from turns where ans is not null
  )
  select jsonb_build_object(
    'days', d, 'since', since,
    'sales', jsonb_build_object(
      'orders', (select count(*) from o), 'total', (select coalesce(sum(total), 0) from o),
      'paidOrders', (select count(*) from o where paid), 'paidTotal', (select coalesce(sum(total), 0) from o where paid),
      'avg', (select coalesce(round(avg(total)), 0) from o),
      'byDay', (select coalesce(jsonb_agg(jsonb_build_object('day', dd::date, 'orders', (select count(*) from o where o.at_::date = dd::date), 'total', (select coalesce(sum(total), 0) from o where o.at_::date = dd::date)) order by dd), '[]')
        from generate_series(since, date_trunc('day', now()), interval '1 day') dd),
      'bySource', (select coalesce(jsonb_object_agg(src, n), '{}') from (select coalesce(nullif(data->'utm'->>'source', ''), nullif(data->>'channel', ''), 'Directo') src, count(*) n from o group by 1) q)),
    'chats', jsonb_build_object(
      'newThreads', (select count(*) from public.chat_threads where shop_id = p_shop and created_at >= since),
      'inByChannel', (select coalesce(jsonb_object_agg(channel, n), '{}') from (select channel, count(*) n from m where dir = 'in' group by 1) q),
      'outByChannel', (select coalesce(jsonb_object_agg(channel, n), '{}') from (select channel, count(*) n from m where dir in ('out', 'bot') group by 1) q),
      'inByDay', (select coalesce(jsonb_agg(jsonb_build_object('day', dd::date, 'n', (select count(*) from m where m.dir = 'in' and m.created_at::date = dd::date)) order by dd), '[]')
        from generate_series(since, date_trunc('day', now()), interval '1 day') dd),
      'waiting', (select count(*) from public.chat_threads t where t.shop_id = p_shop and t.status <> 'cerrado' and t.last_in_at is not null
        and not exists (select 1 from public.chat_messages y where y.thread_id = t.id and y.dir in ('out', 'bot') and y.created_at >= t.last_in_at)),
      'autoReplies', (select count(*) from m where dir = 'bot')),
    'response', jsonb_build_object(
      'medianMin', (select round(percentile_cont(0.5) within group (order by mins)::numeric, 1) from resp),
      'answered', (select count(*) from resp), 'turns', (select count(*) from turns),
      'byAgent', (select coalesce(jsonb_agg(jsonb_build_object('user', who, 'name', coalesce(nullif((select name from public.shop_members sm where sm.shop_id = p_shop and sm.user_id = who), ''), (select name from public.nexo_profiles np where np.user_id = who), 'Dueño'),
          'replies', n, 'medianMin', med) order by med), '[]')
        from (select who, count(*) n, round(percentile_cont(0.5) within group (order by mins)::numeric, 1) med from resp group by who) q)),
    'whatsapp', jsonb_build_object('replyOnly', coalesce((wa->>'replyOnly')::boolean, false), 'limit', lim, 'capOn', coalesce(wa->>'freeCap', 'true') <> 'false',
      'usedThisMonth', (select count(*) from public.chat_messages cm join public.chat_threads t on t.id = cm.thread_id where cm.shop_id = p_shop and t.channel = 'whatsapp' and cm.dir in ('out', 'bot') and cm.created_at >= month0)),
    'posts', jsonb_build_object(
      'byStatus', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from public.biz_posts where shop_id = p_shop and coalesce(scheduled_at, created_at) >= since group by 1) q),
      'top', (select coalesce(jsonb_agg(x), '[]') from (select jsonb_build_object('id', id, 'body', left(body, 120), 'at', scheduled_at, 'networks', networks, 'results', results) x
        from public.biz_posts where shop_id = p_shop and status = 'publicada' and scheduled_at >= since order by scheduled_at desc limit 8) q)),
    'funnel', jsonb_build_object(
      'conversations', (select count(*) from public.chat_threads where shop_id = p_shop and created_at >= since),
      'contacts', (select count(distinct ct.contact_id) from public.biz_contact_threads ct join public.chat_threads t on t.id = ct.thread_id where ct.shop_id = p_shop and t.created_at >= since),
      'deals', (select count(*) from public.biz_deals where shop_id = p_shop and created_at >= since),
      'won', (select count(*) from public.biz_deals where shop_id = p_shop and won_at >= since),
      'wonValue', (select coalesce(sum(value), 0) from public.biz_deals where shop_id = p_shop and won_at >= since),
      'buyers', (select count(distinct c.id) from public.biz_contacts c join o on (public.biz_norm_phone(o.data->'customer'->>'phone') = any(c.phones) or public.biz_norm_email(o.data->'customer'->>'email') = any(c.emails))
        where c.shop_id = p_shop and c.merged_into is null and exists (select 1 from public.biz_contact_threads ct where ct.contact_id = c.id)),
      'fromAds', (select count(*) from o where coalesce(data->'utm'->>'medium', '') ~* '(cpc|paid|ads?|social_paid)' or coalesce(data->'utm'->>'source', '') ~* '(facebook|instagram|meta|fb|ig)_?ads?')),
    'pipeline', (select coalesce(jsonb_object_agg(stage, jsonb_build_object('n', n, 'value', v)), '{}') from (select stage, count(*) n, sum(value) v from public.biz_deals where shop_id = p_shop group by 1) q)
  ) into out;
  return out;
end $$;

-- Lo de hoy para la pantalla de Inicio (cualquier nivel del equipo).
create or replace function public.biz_today(p_shop uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d0 timestamptz := date_trunc('day', now()); r int := public.nx_shop_rank(p_shop);
begin
  if r < 1 then raise exception 'Sin permiso'; end if;
  return jsonb_build_object(
    'waiting', (select count(*) from public.chat_threads t where t.shop_id = p_shop and t.status <> 'cerrado' and t.last_in_at is not null
      and not exists (select 1 from public.chat_messages y where y.thread_id = t.id and y.dir in ('out', 'bot') and y.created_at >= t.last_in_at)),
    'unread', (select count(*) from public.chat_threads where shop_id = p_shop and unread > 0),
    'mine', (select count(*) from public.chat_threads where shop_id = p_shop and assignee = auth.uid() and status <> 'cerrado'),
    'tasksDue', (select count(*) from public.chat_tasks where shop_id = p_shop and not done and due_at < now() + interval '1 day'),
    'newContacts', (select count(*) from public.biz_contacts where shop_id = p_shop and created_at >= d0 and merged_into is null),
    'nextPosts', (select coalesce(jsonb_agg(x order by x->>'at'), '[]') from (select jsonb_build_object('id', id, 'body', left(body, 90), 'at', scheduled_at, 'networks', networks, 'status', status) x
      from public.biz_posts where shop_id = p_shop and status in ('programada', 'fallida') order by scheduled_at limit 4) q),
    -- Ventas solo para supervisor o más (montos del negocio).
    'sales', case when r >= 3 then (select jsonb_build_object('orders', count(*), 'total', coalesce(sum((data->>'total')::numeric), 0))
      from public.records where shop_id = p_shop and kind = 'orders' and (data->>'createdAt')::timestamptz >= d0 and coalesce(data->>'payment', '') not in ('cancelado', 'reembolsado')) end,
    'whatsapp', case when r >= 3 then (select jsonb_build_object('used', (select count(*) from public.chat_messages cm join public.chat_threads t on t.id = cm.thread_id
        where cm.shop_id = p_shop and t.channel = 'whatsapp' and cm.dir in ('out', 'bot') and cm.created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc'),
        'limit', least(100000, greatest(1, coalesce(nullif(a.data->'settings'->'nexo'->'whatsapp'->>'freeLimit', '')::numeric::int, 1000))),
        'replyOnly', coalesce((a.data->'settings'->'nexo'->'whatsapp'->>'replyOnly')::boolean, false))
      from public.shop_admin a where a.shop_id = p_shop) end);
end $$;

revoke execute on function public.biz_contact_orders(uuid), public.biz_duplicates(uuid), public.biz_merge(uuid, uuid), public.biz_confirm(uuid, text, text),
  public.biz_import(uuid, jsonb), public.biz_stats(uuid, int), public.biz_today(uuid) from public, anon;
grant execute on function public.biz_contact_orders(uuid), public.biz_duplicates(uuid), public.biz_merge(uuid, uuid), public.biz_confirm(uuid, text, text),
  public.biz_import(uuid, jsonb), public.biz_stats(uuid, int), public.biz_today(uuid) to authenticated;

-- Endurecer: los disparadores no se llaman desde la API y las funciones de formato tienen search_path fijo.
revoke execute on function public.biz_deal_touch(), public.biz_note_author(), public.biz_on_thread(), public.biz_contact_keys(), public.biz_post_touch() from public, anon, authenticated;
alter function public.biz_norm_phone(text) set search_path = public;
alter function public.biz_tail(text) set search_path = public;
alter function public.biz_norm_email(text) set search_path = public;

-- Tiempo real para contactos y oportunidades (RLS decide quién los recibe).
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'biz_contacts') then execute 'alter publication supabase_realtime add table public.biz_contacts'; end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'biz_deals') then execute 'alter publication supabase_realtime add table public.biz_deals'; end if;
  end if;
end $$;

-- Contactos para los chats que ya existían.
do $$ declare t public.chat_threads; begin
  for t in select * from public.chat_threads where not exists (select 1 from public.biz_contact_threads ct where ct.thread_id = chat_threads.id) order by created_at loop
    perform public.biz_link_thread(t);
  end loop;
end $$;
