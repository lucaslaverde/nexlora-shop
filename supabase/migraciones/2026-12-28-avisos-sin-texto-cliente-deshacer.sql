-- Nexlora Shop · 28 de diciembre de 2026 · Deshacer: avisos como antes
-- Solo cambia las funciones nx_notify y nexo_notify. No toca tablas ni datos.
create or replace function public.nx_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare n jsonb; d jsonb := new.data; title text; msg text; tags jsonb;
begin
  select a.data->'settings'->'notify' into n from public.shop_admin a where a.shop_id = new.shop_id;
  if n is null or not coalesce((n->>'enabled')::boolean, false) or coalesce(n->>'ntfyTopic', '') !~ '^[A-Za-z0-9_-]{16,64}$' then return new; end if;
  if new.kind = 'orders' and coalesce((d->>'pending')::boolean, false) then
    title := 'Pedido #' || coalesce(d->>'number', '?') || ' · ' || public.nx_money(coalesce((d->>'total')::numeric, 0));
    msg := concat_ws(' · ', nullif(split_part(btrim(coalesce(d->'customer'->>'name', '')), ' ', 1), ''), nullif(d->>'city', ''),
             case d->>'paymentMethod' when 'contraentrega' then 'contra entrega (confírmalo)' when 'transferencia' then 'transferencia' when 'whatsapp' then 'por WhatsApp' when 'wompi' then 'pago en línea (esperando a Wompi)' end)
           || E'\n' || coalesce((select string_agg((i->>'qty') || ' × ' || (i->>'title'), E'\n') from (select value i from jsonb_array_elements(coalesce(d->'items', '[]')) limit 5) x), '');
    tags := '["package"]';
  elsif new.kind = 'inbox' and d->>'type' = 'contacto' and d ? 'quote' then
    title := 'Cotización 3D de ' || coalesce(nullif(split_part(btrim(coalesce(d->>'name', '')), ' ', 1), ''), 'un cliente');
    msg := left(coalesce(d->'quote'->>'idea', ''), 160) || E'\n' || 'Estimado: ' || public.nx_money(coalesce((d->'quote'->>'low')::numeric, 0)) || ' – ' || public.nx_money(coalesce((d->'quote'->>'high')::numeric, 0));
    tags := '["printer"]';
  elsif new.kind = 'inbox' and d->>'type' = 'contacto' and d ? 'formId' then
    title := 'Formulario nuevo'; msg := coalesce(nullif(split_part(btrim(coalesce(d->>'name', '')), ' ', 1), ''), 'Alguien') || ' llenó un formulario en la tienda.'; tags := '["memo"]';
  elsif new.kind = 'inbox' and d->>'type' = 'contacto' and d->>'source' = 'Página de contacto' then
    title := '✉️ Mensaje de ' || coalesce(left(nullif(split_part(btrim(coalesce(d->>'name', '')), ' ', 1), ''), 40), 'un cliente');
    -- El texto del cliente no sale a ntfy: puede traer correos, direcciones o documentos.
    msg := 'Léelo y respóndelo desde el panel.'; tags := '["envelope"]';
  elsif new.kind = 'inbox' and d->>'type' = 'pqr' then
    title := '⚠️ ' || upper(coalesce(d->>'kind', 'PQR')) || ' ' || coalesce(d->>'radicado', '') ; msg := coalesce(nullif(split_part(btrim(coalesce(d->>'name', '')), ' ', 1), ''), 'Un cliente') || case when coalesce(d->>'orderNumber', '') <> '' then ' · pedido #' || (d->>'orderNumber') else '' end || E'\n' || left(coalesce(d->>'message', ''), 160) || E'\nTienes 15 días hábiles para responder.'; tags := '["warning"]';
  elsif new.kind = 'inbox' and d->>'type' = 'pago' then
    title := case when d->>'status' = 'APPROVED' then '💳 Pago aprobado · pedido #' else '⚠️ Pago anulado · pedido #' end || coalesce(d->>'number', '?');
    msg := public.nx_money(coalesce((d->>'amount')::numeric, 0)) || ' con Wompi' || case when coalesce(d->>'method', '') <> '' then ' (' || (d->>'method') || ')' else '' end || case when d->>'env' = 'test' then ' · PRUEBA' else '' end;
    tags := '["moneybag"]';
  elsif new.kind = 'inbox' and d->>'type' = 'resena' then
    title := 'Reseña nueva por aprobar'; msg := repeat('★', coalesce((d->>'stars')::int, 0)) || ' ' || left(coalesce(d->>'text', ''), 120); tags := '["star"]';
  else return new; end if;
  perform net.http_post(url := 'https://ntfy.sh/',
    body := jsonb_build_object('topic', n->>'ntfyTopic', 'title', title, 'message', msg, 'tags', tags, 'click', coalesce(n->>'clickUrl', '')),
    headers := '{"Content-Type": "application/json"}'::jsonb);
  return new;
exception when others then return new;
end $$;

create or replace function public.nexo_notify() returns trigger
language plpgsql volatile security definer set search_path = public as $$
declare doc jsonb; topic text; t public.chat_threads; recent int;
begin
  if new.dir <> 'in' then return new; end if;
  select a.data into doc from public.shop_admin a where a.shop_id = new.shop_id;
  topic := doc->'settings'->'notify'->>'ntfyTopic';
  if not coalesce((doc->'settings'->'notify'->>'enabled')::boolean, false) or coalesce(topic, '') = '' then return new; end if;
  select count(*) into recent from public.chat_messages where thread_id = new.thread_id and id < new.id and created_at > now() - interval '10 minutes';
  if recent > 0 then return new; end if;
  select * into t from public.chat_threads where id = new.thread_id;
  begin
    perform net.http_post(url := 'https://ntfy.sh/',
      body := jsonb_build_object('topic', topic, 'title', 'Mensaje nuevo · ' || case t.channel when 'whatsapp' then 'WhatsApp' when 'sms' then 'SMS' when 'email' then 'Correo' else 'Chat de la tienda' end,
        'message', coalesce(nullif(split_part(t.name, ' ', 1), ''), 'Un cliente') || ': ' || left(new.body, 120),
        'tags', jsonb_build_array('speech_balloon'), 'click', coalesce(doc->'settings'->'notify'->>'clickUrl', '')),
      headers := '{"Content-Type": "application/json"}'::jsonb);
  exception when others then null; -- el aviso nunca bloquea el mensaje
  end;
  return new;
end $$;
