-- Nexlora Business · los días se cuentan con la hora de Colombia (antes, con la del servidor en UTC:
-- desde las 7 p. m. «Ventas de hoy» volvía a cero y las ventas de la noche salían al día siguiente).
-- Solo cambia la zona horaria de tres funciones de lectura; no toca datos. Se puede correr varias veces.
-- Deshacer: 2026-12-28-business-hora-colombia-deshacer.sql
alter function public.biz_today(uuid) set timezone to 'America/Bogota';
alter function public.biz_stats(uuid, int) set timezone to 'America/Bogota';
alter function public.biz_ads(uuid, int) set timezone to 'America/Bogota';
