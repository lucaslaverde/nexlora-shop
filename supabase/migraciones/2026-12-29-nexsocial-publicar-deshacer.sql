-- Deshacer «Business publica en NexSocial». Antes, vuelve a publicar la función «business» anterior.
drop function if exists public.nexsocial_ticket_redeem(text);
drop function if exists public.nexsocial_ticket_create(uuid, jsonb);
drop table if exists public.nexsocial_tickets;
create or replace function public.biz_publish_tick() returns void
language plpgsql volatile security definer set search_path = public as $$
declare k text; base text;
begin
  if not exists (select 1 from public.biz_posts where status = 'programada' and scheduled_at <= now() and networks && array['instagram', 'facebook']::text[]) then return; end if;
  select secret into k from public.nexo_internal where id = 1;
  base := current_setting('app.nexo_url', true);
  if coalesce(base, '') = '' then base := (select value from public.nexo_settings where key = 'functions_url'); end if;
  if coalesce(base, '') = '' or k is null then return; end if;
  perform net.http_post(url := base || '/business?accion=vencidas', body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-nexo-internal', k));
end $$;
revoke execute on function public.biz_publish_tick() from public, anon, authenticated;
create or replace function public.biz_post_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and new.status = 'programada' and old.status = 'fallida' then new.tries := 0; new.results := '{}'; end if;
  return new;
end $$;
