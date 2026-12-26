-- Nexlora Business · embudo de anuncios: chats que llegaron desde un anuncio o publicación de Meta
-- (Nexo guarda el «referral» en chat_messages.meta), cuáles anuncios traen más y cuántos compraron.
-- Supervisor o más. Se puede correr varias veces. Deshacer: 2026-12-26-business-anuncios-deshacer.sql
create or replace function public.biz_ads(p_shop uuid, p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare since timestamptz := date_trunc('day', now()) - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 366) - 1);
begin
  if public.nx_shop_rank(p_shop) < 3 then raise exception 'Las estadísticas son para supervisores, administradores y el dueño'; end if;
  return (with ref as (
    select distinct on (cm.thread_id) cm.thread_id, t.channel, cm.meta->'referral' r
    from public.chat_messages cm join public.chat_threads t on t.id = cm.thread_id
    where cm.shop_id = p_shop and cm.dir = 'in' and cm.created_at >= since and cm.meta ? 'referral'
    order by cm.thread_id, cm.id
  ), buyers as (
    select distinct ct.thread_id from ref join public.biz_contact_threads ct on ct.thread_id = ref.thread_id
    join public.biz_contacts c on c.id = ct.contact_id
    where exists (select 1 from public.records o where o.shop_id = p_shop and o.kind = 'orders' and (o.data->>'createdAt')::timestamptz >= since
      and (public.biz_norm_phone(o.data->'customer'->>'phone') = any(c.phones) or public.biz_norm_email(o.data->'customer'->>'email') = any(c.emails)))
  )
  select jsonb_build_object(
    'chats', (select count(*) from ref),
    'buyers', (select count(*) from buyers),
    'byChannel', (select coalesce(jsonb_object_agg(channel, n), '{}') from (select channel, count(*) n from ref group by 1) q),
    'top', (select coalesce(jsonb_agg(jsonb_build_object('headline', h, 'source', src, 'url', u, 'n', n, 'buyers', b) order by n desc), '[]') from (
      select coalesce(nullif(r->>'headline', ''), nullif(r->>'id', ''), 'Anuncio sin nombre') h, r->>'source' src, r->>'url' u, count(*) n,
        count(*) filter (where thread_id in (select thread_id from buyers)) b
      from ref group by 1, 2, 3 order by count(*) desc limit 6) q)));
end $$;
revoke execute on function public.biz_ads(uuid, int) from public, anon;
grant execute on function public.biz_ads(uuid, int) to authenticated;
