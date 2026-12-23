-- 23/12/2026 · Cuentas de cliente: el comprador con sesión y correo confirmado ve sus pedidos (my_orders).

-- "Mi cuenta" del comprador: con sesión (Supabase Auth) y correo confirmado, sus pedidos en esta tienda.
-- Solo los pedidos cuyo correo es el de la cuenta; devuelve lo mismo que el enlace privado (sin costos ni notas).
create or replace function public.my_orders(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.shops; em text; nm text; last jsonb;
begin
  select lower(btrim(u.email)), coalesce(u.raw_user_meta_data->>'name', '') into em, nm
    from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null;
  if coalesce(em, '') = '' then return null; end if;
  select * into s from public.shops where slug = lower(p_slug);
  if s.id is null then return null; end if;
  -- El perfil sale del último pedido hecho con ese mismo correo (no del CRM, que puede unir contactos por celular).
  select r.data into last from public.records r
    where r.shop_id = s.id and r.kind = 'orders' and lower(btrim(coalesce(r.data->'customer'->>'email', ''))) = em
    order by (r.data->>'number')::int desc limit 1;
  return jsonb_build_object(
    'email', em,
    'name', coalesce(nullif(last->'customer'->>'name', ''), nm),
    'profile', case when last is null then null else jsonb_build_object('name', last->'customer'->'name', 'phone', last->'customer'->'phone', 'department', last->'department', 'city', last->'city', 'address', last->'address') end,
    'orders', coalesce((select jsonb_agg(public.nx_public_order(public.nx_wompi_overlay(s.id, q.data), null) order by q.n desc) from (
        select r.data, (r.data->>'number')::int n from public.records r
        where r.shop_id = s.id and r.kind = 'orders' and r.data->>'token' is not null
          and lower(btrim(coalesce(r.data->'customer'->>'email', ''))) = em
        order by (r.data->>'number')::int desc limit 100) q), '[]'::jsonb));
end $$;
revoke execute on function public.my_orders(text) from public, anon;
grant execute on function public.my_orders(text) to authenticated;
