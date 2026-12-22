-- Deshace 2026-12-22-nexo.sql (BORRA todos los chats guardados en el servidor).
drop trigger if exists nexo_notify on public.chat_messages;
drop function if exists public.nexo_thread_for(uuid, text, text, text);
drop function if exists public.nexo_notify(), public.nexo_status(uuid, text, text, text), public.nexo_inbound(uuid, text, text, text, text, text, jsonb),
  public.chat_poll(text, uuid, text, bigint), public.chat_post(text, uuid, text, text, jsonb), public.nx_chat_thread(text, uuid, text), public.chat_start(text, text, jsonb), public.nx_sha(text);
drop table if exists public.chat_messages;
drop table if exists public.chat_threads;
delete from public.shop_secrets where name in ('wa_token', 'wa_app_secret', 'twilio_token');
alter table public.shop_secrets drop constraint if exists shop_secrets_name_check;
alter table public.shop_secrets add constraint shop_secrets_name_check check (name in ('brevo_key', 'wompi_integrity', 'wompi_events'));
create or replace function public.set_shop_secret(p_shop uuid, p_name text, p_value text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.nx_is_owner(p_shop) then raise exception 'Sin permiso'; end if;
  if p_name not in ('brevo_key', 'wompi_integrity', 'wompi_events') then raise exception 'Clave no válida'; end if;
  if coalesce(btrim(p_value), '') = '' then delete from public.shop_secrets where shop_id = p_shop and name = p_name; return false; end if;
  if length(p_value) > 300 then raise exception 'Clave demasiado larga'; end if;
  if p_name = 'wompi_integrity' and btrim(p_value) !~ '^(test|prod)_integrity_[A-Za-z0-9_-]+$' then raise exception 'El secreto de integridad empieza por test_integrity_ o prod_integrity_'; end if;
  if p_name = 'wompi_events' and btrim(p_value) !~ '^(test|prod)_events_[A-Za-z0-9_-]+$' then raise exception 'El secreto de eventos empieza por test_events_ o prod_events_'; end if;
  insert into public.shop_secrets (shop_id, name, value) values (p_shop, p_name, btrim(p_value))
    on conflict (shop_id, name) do update set value = excluded.value, updated_at = now();
  return true;
end $$;
