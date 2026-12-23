-- 23/12/2026 · Cuentas de cliente: el comprador con sesión y correo confirmado ve sus pedidos (my_orders).

-- "Mi cuenta" del comprador: con sesión (Supabase Auth) y correo confirmado, sus pedidos en esta tienda.
-- Solo los pedidos cuyo correo es el de la cuenta; devuelve lo mismo que el enlace privado (sin costos ni notas).
create or replace function public.my_orders(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s public.shops; em text; nm text; cust jsonb;
begin
  select lower(btrim(u.email)), coalesce(u.raw_user_meta_data->>'name', '') into em, nm
    from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null;
  if coalesce(em, '') = '' then return null; end if;
  select * into s from public.shops where slug = lower(p_slug);
  if s.id is null then return null; end if;
  select c into cust from public.shop_admin a, jsonb_array_elements(a.data->'customers') c
    where a.shop_id = s.id and lower(btrim(coalesce(c->>'email', ''))) = em limit 1;
  return jsonb_build_object(
    'email', em,
    'name', coalesce(nullif(cust->>'name', ''), nm),
    'profile', case when cust is null then null else jsonb_build_object('name', cust->'name', 'phone', cust->'phone', 'department', cust->'department', 'city', cust->'city', 'address', cust->'address') end,
    'orders', coalesce((select jsonb_agg(public.nx_public_order(public.nx_wompi_overlay(s.id, q.data), cust) order by q.n desc) from (
        select r.data, (r.data->>'number')::int n from public.records r
        where r.shop_id = s.id and r.kind = 'orders' and r.data->>'token' is not null
          and (lower(btrim(coalesce(r.data->'customer'->>'email', ''))) = em)
        order by (r.data->>'number')::int desc limit 100) q), '[]'::jsonb));
end $$;
revoke execute on function public.my_orders(text) from public, anon;
grant execute on function public.my_orders(text) to authenticated;
