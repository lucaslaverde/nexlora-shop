-- Deshacer «estado de NexSocial»: Business y el panel vuelven a mostrar solo el código.
drop function if exists public.nexsocial_link_status(uuid);
