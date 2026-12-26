-- Deshace 2026-12-26-business-publicar.sql (no toca las publicaciones).
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'biz-publicar';
  end if;
end $$;
drop function if exists public.biz_publish_tick();
