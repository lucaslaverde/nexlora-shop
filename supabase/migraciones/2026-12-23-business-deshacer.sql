-- Deshace 2026-12-23-business.sql (Nexlora Business). Borra contactos, oportunidades, notas y publicaciones de Business.
-- Los chats, mensajes, pedidos y el CRM del panel NO se tocan.
drop trigger if exists biz_on_thread on public.chat_threads;
drop function if exists public.biz_on_thread();
drop function if exists public.biz_today(uuid);
drop function if exists public.biz_stats(uuid, int);
drop function if exists public.biz_confirm(uuid, text, text);
drop function if exists public.biz_import(uuid, jsonb);
drop function if exists public.biz_merge(uuid, uuid);
drop function if exists public.biz_duplicates(uuid);
drop function if exists public.biz_contact_orders(uuid);
drop table if exists public.biz_settings;
drop table if exists public.biz_posts;
drop table if exists public.biz_notes;
drop table if exists public.biz_deals;
drop table if exists public.biz_contact_threads;
drop table if exists public.biz_contacts;
drop function if exists public.biz_post_touch();
drop function if exists public.biz_deal_touch();
drop function if exists public.biz_link_thread(public.chat_threads);
drop function if exists public.biz_thread_keys(public.chat_threads);
drop function if exists public.biz_contact_keys();
drop function if exists public.biz_note_author();
drop function if exists public.biz_norm_email(text);
drop function if exists public.biz_tail(text);
drop function if exists public.biz_norm_phone(text);
-- El programador de publicaciones (2026-12-26) depende de biz_posts.
do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.unschedule(jobid) from cron.job where jobname = 'biz-publicar'; end if; end $$;
drop function if exists public.biz_publish_tick();
drop function if exists public.biz_ads(uuid, int);
