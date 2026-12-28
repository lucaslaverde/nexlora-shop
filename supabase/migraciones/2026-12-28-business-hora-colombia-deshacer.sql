-- Deshace 2026-12-28-business-hora-colombia.sql: las funciones vuelven a la zona horaria del servidor.
alter function public.biz_today(uuid) reset timezone;
alter function public.biz_stats(uuid, int) reset timezone;
alter function public.biz_ads(uuid, int) reset timezone;
