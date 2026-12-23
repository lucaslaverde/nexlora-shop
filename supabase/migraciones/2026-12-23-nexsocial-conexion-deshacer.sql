-- Deshacer «Conectar una tienda con NexSocial». Las etiquetas ya hechas en NexSocial no dependen de esto.
drop function if exists public.nexsocial_link_create(uuid);
drop function if exists public.nexsocial_link_redeem(text);
drop table if exists public.nexsocial_link_fails;
drop table if exists public.nexsocial_links;
