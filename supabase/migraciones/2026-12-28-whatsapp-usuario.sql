-- WhatsApp con nombre de usuario (28/12/2026): Meta puede ocultar el celular del cliente y mandar solo su identificador
-- (BSUID, por ejemplo US.13491208655302741918). wa_user lo guarda; address sigue siendo el celular y, si no se conoce, el identificador.
alter table public.chat_threads add column if not exists wa_user text;
create unique index if not exists chat_threads_wa_user on public.chat_threads (shop_id, wa_user) where wa_user is not null;

create or replace function public.nexo_inbound(p_shop uuid, p_channel text, p_address text, p_name text, p_body text, p_ext text, p_meta jsonb) returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare tid uuid; mid bigint; ph text := left(coalesce(p_address, ''), 120); wu text; un text; byu public.chat_threads; byp public.chat_threads;
begin
  if p_channel not in ('whatsapp', 'sms', 'email', 'messenger', 'instagram') then raise exception 'canal'; end if;
  if p_channel = 'whatsapp' then
    wu := nullif(left(coalesce(p_meta->>'waUser', ''), 200), ''); un := nullif(left(coalesce(p_meta->>'waName', ''), 60), '');
  end if;
  if ph = '' and wu is null then raise exception 'sin remitente'; end if;
  if wu is not null then
    -- Dos mensajes seguidos de la misma persona no pueden crear dos chats.
    perform pg_advisory_xact_lock(hashtextextended(p_shop::text || wu, 0));
    select * into byu from public.chat_threads where shop_id = p_shop and channel = 'whatsapp' and wa_user = wu;
    if ph <> '' then select * into byp from public.chat_threads where shop_id = p_shop and channel = 'whatsapp' and address = ph; end if;
    if byp.id is not null then
      -- Ya había un chat con ese celular: sigue siendo el principal. El otro queda como historial, sin borrar nada.
      if byu.id is not null and byu.id <> byp.id then update public.chat_threads set wa_user = null where id = byu.id; end if;
      if byp.wa_user is distinct from wu then update public.chat_threads set wa_user = wu where id = byp.id; end if;
      tid := byp.id;
    elsif byu.id is not null then
      if ph <> '' then update public.chat_threads set address = ph where id = byu.id; end if; -- Meta ya mostró el celular
      tid := byu.id;
    end if;
  end if;
  if tid is not null then
    update public.chat_threads set last_in_at = now(), last_at = now(), name = case when name = '' then left(coalesce(p_name, ''), 80) else name end where id = tid;
  else
    insert into public.chat_threads as t (shop_id, channel, address, name, wa_user, last_in_at, last_at)
      values (p_shop, p_channel, coalesce(nullif(ph, ''), wu), left(coalesce(p_name, ''), 80), wu, now(), now())
      on conflict (shop_id, channel, address) where channel <> 'web'
      do update set last_in_at = now(), last_at = now(), name = case when t.name = '' then excluded.name else t.name end, wa_user = coalesce(excluded.wa_user, t.wa_user)
      returning id into tid;
  end if;
  if un is not null then update public.chat_threads set contact = contact || jsonb_build_object('username', un) where id = tid and contact->>'username' is distinct from un; end if;
  insert into public.chat_messages (shop_id, thread_id, dir, body, meta, ext_id, sender)
    values (p_shop, tid, 'in', left(coalesce(nullif(btrim(p_body), ''), '[mensaje sin texto]'), 4096), coalesce(p_meta, '{}') - 'waUser' - 'waName', nullif(p_ext, ''), null)
    on conflict (shop_id, ext_id) where ext_id is not null do nothing
    returning id into mid;
  return mid;
end $$;

-- El cliente cambió de número: Meta le da otro identificador. El chat sigue siendo el mismo y queda una nota interna.
create or replace function public.nexo_wa_moved(p_shop uuid, p_prev text, p_from text, p_user text, p_phone text, p_ext text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare t public.chat_threads; adr text := coalesce(nullif(p_phone, ''), nullif(p_user, ''));
begin
  if exists (select 1 from public.chat_messages where shop_id = p_shop and ext_id = p_ext) then return true; end if;
  select * into t from public.chat_threads where shop_id = p_shop and channel = 'whatsapp'
    and ((coalesce(p_prev, '') <> '' and wa_user = p_prev) or (coalesce(p_from, '') <> '' and address = p_from))
    order by (wa_user is not distinct from p_prev) desc limit 1;
  if t.id is null or adr is null then return false; end if;
  -- Si esa persona ya escribió desde el número nuevo, hay otro chat: no se tocan, solo queda la nota.
  if not exists (select 1 from public.chat_threads where shop_id = p_shop and channel = 'whatsapp' and id <> t.id and (address = adr or wa_user = nullif(p_user, ''))) then
    update public.chat_threads set address = adr, wa_user = coalesce(nullif(p_user, ''), wa_user) where id = t.id;
  end if;
  insert into public.chat_messages (shop_id, thread_id, dir, body, meta, ext_id) values (p_shop, t.id, 'note', 'Este cliente cambió de número de WhatsApp.' || case when coalesce(p_phone, '') <> '' then ' El nuevo es +' || p_phone || '.' else ' Meta todavía no muestra el nuevo.' end, '{"by":"Nexo"}', nullif(p_ext, ''))
    on conflict (shop_id, ext_id) where ext_id is not null do nothing;
  return true;
end $$;
revoke execute on function public.nexo_wa_moved(uuid, text, text, text, text, text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.nexo_wa_moved(uuid, text, text, text, text, text) to service_role';
  end if;
end $$;

create or replace function public.biz_thread_keys(t public.chat_threads) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare k text[] := '{}'; em text;
begin
  -- WhatsApp entrega el número completo con indicativo (sin «+»): se usa tal cual. Solo cuenta como verificado
  -- cuando la persona ya escribió desde ese número (un chat que inició la tienda puede ser a cualquier número).
  if t.channel = 'whatsapp' and t.last_in_at is not null and t.address ~ '^\+?\d+$' and public.biz_norm_phone('+' || t.address) is not null then k := k || ('tel:' || public.biz_norm_phone('+' || t.address)); end if;
  if t.channel = 'whatsapp' and t.wa_user is not null then k := k || ('wa:' || t.wa_user); end if; -- identificador de Meta (sirve aunque no muestre el celular)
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

create or replace function public.biz_link_thread(t public.chat_threads) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare cid uuid; k text[]; ph text; em text; nm text; cl jsonb;
begin
  k := public.biz_thread_keys(t);
  ph := case when t.channel = 'whatsapp' and t.last_in_at is not null and t.address ~ '^\+?\d+$' then public.biz_norm_phone('+' || t.address) end;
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
      case when t.channel = 'email' then split_part(t.address, '@', 1) when t.channel = 'whatsapp' and t.address !~ '^\+?\d+$' then coalesce('@' || nullif(t.contact->>'username', ''), 'Cliente de WhatsApp') when t.channel in ('whatsapp', 'sms') then '+' || t.address else 'Visitante' end), 80);
    cl := jsonb_build_object(
      'phones', to_jsonb(array_remove(array[case when t.channel = 'sms' or (t.channel = 'whatsapp' and t.last_in_at is null and t.address ~ '^\+?\d+$') then public.biz_norm_phone('+' || t.address) end, public.biz_norm_phone(t.contact->>'phone')], null)),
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

create or replace function public.biz_on_thread() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.customer_id is distinct from old.customer_id or (old.last_in_at is null and new.last_in_at is not null) or new.name is distinct from old.name
     or new.contact is distinct from old.contact or new.address is distinct from old.address or new.wa_user is distinct from old.wa_user or new.last_at > old.last_at + interval '1 minute' then
    perform public.biz_link_thread(new);
  end if;
  return new;
end $$;
