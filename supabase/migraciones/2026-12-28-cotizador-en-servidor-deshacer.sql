-- Deshace 2026-12-28-cotizador-en-servidor.sql. Antes hay que volver a la web anterior: la nueva pide el precio a esta función.
drop function if exists public.quote_3d(text, jsonb);
drop function if exists public.nx_num3d(jsonb);
