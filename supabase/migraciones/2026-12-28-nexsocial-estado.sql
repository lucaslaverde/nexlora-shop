-- ¿NexSocial ya usó el código de esta tienda? El equipo lo ve en Business y en el panel (sin mostrar códigos).
-- Solo añade una función. Se puede correr varias veces. Deshacer: 2026-12-28-nexsocial-estado-deshacer.sql
create or replace function public.nexsocial_link_status(p_shop uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if public.nx_shop_rank(p_shop) < 1 then raise exception 'Sin permiso'; end if;
  return jsonb_build_object('linked_at', (select max(used_at) from public.nexsocial_links where shop_id = p_shop));
end $$;
revoke execute on function public.nexsocial_link_status(uuid) from public, anon;
grant execute on function public.nexsocial_link_status(uuid) to authenticated;
