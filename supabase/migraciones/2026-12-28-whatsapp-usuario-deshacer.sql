-- Deshacer «WhatsApp con nombre de usuario». Antes, vuelve a la función nexo anterior (v6).
-- No borra la columna wa_user ni ningún chat: los que no tienen celular quedan con el identificador de Meta en address.
drop function if exists public.nexo_wa_moved(uuid, text, text, text, text, text);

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

create or replace function public.biz_on_thread() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.customer_id is distinct from old.customer_id or (old.last_in_at is null and new.last_in_at is not null) or new.name is distinct from old.name
     or new.contact is distinct from old.contact or new.last_at > old.last_at + interval '1 minute' then
    perform public.biz_link_thread(new);
  end if;
  return new;
end $$;
