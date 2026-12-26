-- Nexlora Business · programador de publicaciones. Cada 5 minutos la base le pide a la función «business»
-- que publique en Instagram/Facebook lo que ya venció. Solo llama si hay algo pendiente.
-- Reutiliza la clave interna de Nexo (nexo_internal) y la URL de funciones (nexo_settings.functions_url).
-- Se puede correr varias veces. Deshacer: 2026-12-26-business-publicar-deshacer.sql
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
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'biz-publicar';
    perform cron.schedule('biz-publicar', '*/5 * * * *', 'select public.biz_publish_tick()');
  end if;
end $$;
