-- Nexo: niveles del equipo (23/12/2026). Requiere Nexo v2.
-- dueño (5) > admin (4) > supervisor (3) > agente (2) > lector (1).
--   lector:     ve los chats y las tareas; no escribe nada.
--   agente:     responde, asigna, crea y cierra tareas; borra solo las tareas que él creó.
--   supervisor: además, difusiones, respuestas rápidas y borrar cualquier tarea.
--   admin:      además, invitar, quitar y cambiar niveles (sin tocar a otros admin).
-- (Borrar chats y mensajes no lo puede hacer nadie del equipo: no tiene permiso de columnas desde v2.)
--   dueño:      todo, y es el único que crea administradores.
begin;

alter table public.shop_members drop constraint if exists shop_members_role_check;
alter table public.shop_members add constraint shop_members_role_check check (role in ('admin', 'supervisor', 'agente', 'lector'));
alter table public.shop_invites drop constraint if exists shop_invites_role_check;
alter table public.shop_invites add constraint shop_invites_role_check check (role in ('admin', 'supervisor', 'agente', 'lector'));

create or replace function public.nx_role_rank(p_role text) returns int
language sql immutable set search_path = public as $$
  select case p_role when 'dueño' then 5 when 'admin' then 4 when 'supervisor' then 3 when 'agente' then 2 when 'lector' then 1 else 0 end $$;

-- Nivel de quien llama en la tienda (0 si no es del equipo).
create or replace function public.nx_shop_rank(p_shop uuid) returns int
language sql stable security definer set search_path = public as $$ select public.nx_role_rank(public.nx_shop_role(p_shop)) $$;

-- Chats
drop policy if exists chat_threads_owner on public.chat_threads;
drop policy if exists chat_threads_team_read on public.chat_threads;
drop policy if exists chat_threads_team_edit on public.chat_threads;
create policy chat_threads_team_read on public.chat_threads for select to authenticated using (public.nx_shop_rank(shop_id) >= 1);
create policy chat_threads_team_edit on public.chat_threads for update to authenticated using (public.nx_shop_rank(shop_id) >= 2) with check (public.nx_shop_rank(shop_id) >= 2);

-- Mensajes
drop policy if exists chat_messages_owner on public.chat_messages;
drop policy if exists chat_messages_team_read on public.chat_messages;
drop policy if exists chat_messages_team_write on public.chat_messages;
drop policy if exists chat_messages_team_edit on public.chat_messages;
create policy chat_messages_team_read on public.chat_messages for select to authenticated using (public.nx_shop_rank(shop_id) >= 1);
create policy chat_messages_team_write on public.chat_messages for insert to authenticated
  with check (public.nx_shop_rank(shop_id) >= 2 and dir in ('out', 'note') and exists (select 1 from public.chat_threads t where t.id = thread_id and t.shop_id = chat_messages.shop_id));
create policy chat_messages_team_edit on public.chat_messages for update to authenticated using (public.nx_shop_rank(shop_id) >= 2) with check (public.nx_shop_rank(shop_id) >= 2);

-- Tareas
drop policy if exists chat_tasks_team on public.chat_tasks;
drop policy if exists chat_tasks_team_read on public.chat_tasks;
drop policy if exists chat_tasks_team_write on public.chat_tasks;
drop policy if exists chat_tasks_team_edit on public.chat_tasks;
drop policy if exists chat_tasks_team_delete on public.chat_tasks;
create policy chat_tasks_team_read on public.chat_tasks for select to authenticated using (public.nx_shop_rank(shop_id) >= 1);
create policy chat_tasks_team_write on public.chat_tasks for insert to authenticated
  with check (public.nx_shop_rank(shop_id) >= 2 and (thread_id is null or exists (select 1 from public.chat_threads t where t.id = thread_id and t.shop_id = chat_tasks.shop_id)));
create policy chat_tasks_team_edit on public.chat_tasks for update to authenticated using (public.nx_shop_rank(shop_id) >= 2)
  with check (public.nx_shop_rank(shop_id) >= 2 and (thread_id is null or exists (select 1 from public.chat_threads t where t.id = thread_id and t.shop_id = chat_tasks.shop_id)));
create policy chat_tasks_team_delete on public.chat_tasks for delete to authenticated
  using (public.nx_shop_rank(shop_id) >= 3 or (public.nx_shop_rank(shop_id) >= 2 and created_by = auth.uid()));

-- Respuestas rápidas: todos las usan; las crean y borran supervisor en adelante.
drop policy if exists chat_quick_team on public.chat_quick;
drop policy if exists chat_quick_team_read on public.chat_quick;
drop policy if exists chat_quick_team_manage on public.chat_quick;
create policy chat_quick_team_read on public.chat_quick for select to authenticated using (public.nx_shop_rank(shop_id) >= 1);
create policy chat_quick_team_manage on public.chat_quick for all to authenticated using (public.nx_shop_rank(shop_id) >= 3) with check (public.nx_shop_rank(shop_id) >= 3);

-- Archivos: el lector solo mira.
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'storage') and exists (select 1 from pg_tables where schemaname = 'storage' and tablename = 'objects') then
    execute 'drop policy if exists nexo_media_team_insert on storage.objects';
    execute $p$create policy nexo_media_team_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'nexo-media' and public.nx_shop_rank(public.nx_try_uuid((storage.foldername(name))[1])) >= 2)$p$;
  end if;
end $$;

-- Invitar: admin crea supervisor/agente/lector; solo el dueño crea admin.
create or replace function public.nexo_invite_create(p_shop uuid, p_role text, p_name text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare tok text; n int;
begin
  if public.nx_shop_rank(p_shop) < 4 then raise exception 'Solo el dueño o un administrador invita al equipo'; end if;
  if p_role not in ('admin', 'supervisor', 'agente', 'lector') then raise exception 'Nivel no válido'; end if;
  if p_role = 'admin' and public.nx_shop_role(p_shop) <> 'dueño' then raise exception 'Solo el dueño crea administradores'; end if;
  select count(*) into n from public.shop_invites where shop_id = p_shop and used_at is null and expires_at > now();
  if n >= 30 then raise exception 'Tienes muchas invitaciones abiertas: borra alguna primero'; end if;
  select count(*) into n from public.shop_members where shop_id = p_shop;
  if n >= 50 then raise exception 'El equipo llegó al máximo de 50 personas'; end if;
  tok := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.shop_invites (shop_id, token_hash, role, name) values (p_shop, public.nx_sha(tok), p_role, left(btrim(coalesce(p_name, '')), 60));
  return tok;
end $$;

-- Quitar a alguien: el dueño a cualquiera, un admin a quien esté por debajo; cualquiera puede salirse.
create or replace function public.nexo_member_remove(p_shop uuid, p_user uuid) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare target text;
begin
  select role into target from public.shop_members where shop_id = p_shop and user_id = p_user;
  if target is null then return false; end if;
  if not (p_user = auth.uid() or public.nx_shop_role(p_shop) = 'dueño' or (public.nx_shop_rank(p_shop) = 4 and public.nx_role_rank(target) < 4)) then raise exception 'Sin permiso'; end if;
  delete from public.shop_members where shop_id = p_shop and user_id = p_user;
  delete from public.shop_invites where shop_id = p_shop and created_by = p_user and used_at is null;
  update public.chat_threads set assignee = null where shop_id = p_shop and assignee = p_user;
  return true;
end $$;

-- Cambiar el nivel de alguien del equipo.
create or replace function public.nexo_member_role(p_shop uuid, p_user uuid, p_role text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare target text; me text := public.nx_shop_role(p_shop);
begin
  if p_role not in ('admin', 'supervisor', 'agente', 'lector') then raise exception 'Nivel no válido'; end if;
  if p_user = auth.uid() then raise exception 'No puedes cambiar tu propio nivel'; end if;
  select role into target from public.shop_members where shop_id = p_shop and user_id = p_user;
  if target is null then return false; end if;
  if not (me = 'dueño' or (me = 'admin' and public.nx_role_rank(target) < 4 and p_role <> 'admin')) then raise exception 'Sin permiso para cambiar ese nivel'; end if;
  update public.shop_members set role = p_role where shop_id = p_shop and user_id = p_user;
  if public.nx_role_rank(p_role) < 4 then delete from public.shop_invites where shop_id = p_shop and created_by = p_user and used_at is null; end if;
  if p_role = 'lector' then update public.chat_threads set assignee = null where shop_id = p_shop and assignee = p_user; end if;
  return true;
end $$;

-- Asignar chats: solo a quien puede responder (agente en adelante).
create or replace function public.nexo_assignee_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.assignee is not null and new.assignee is distinct from old.assignee then
    if not (exists (select 1 from public.shops where id = new.shop_id and owner_id = new.assignee)
         or exists (select 1 from public.shop_members where shop_id = new.shop_id and user_id = new.assignee and role <> 'lector')) then
      raise exception 'Solo puedes asignar el chat a alguien del equipo que pueda responder';
    end if;
  end if;
  return new;
end $$;

revoke execute on function public.nx_shop_rank(uuid), public.nexo_member_role(uuid, uuid, text) from public, anon;
grant execute on function public.nx_shop_rank(uuid), public.nexo_member_role(uuid, uuid, text) to authenticated;
revoke execute on function public.nexo_assignee_check() from public, anon, authenticated;

commit;
