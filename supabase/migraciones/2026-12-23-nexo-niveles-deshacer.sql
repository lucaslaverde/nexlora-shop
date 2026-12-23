-- Deshacer «Nexo: niveles del equipo»: vuelve a dueño / admin / agente como en v2.
-- Quien quedó como supervisor pasa a agente; quien quedó como lector, también a agente.
begin;
drop policy if exists chat_threads_team_read on public.chat_threads;
drop policy if exists chat_threads_team_edit on public.chat_threads;
create policy chat_threads_owner on public.chat_threads for all to authenticated
  using (public.nx_can_chat(shop_id)) with check (public.nx_can_chat(shop_id));
drop policy if exists chat_messages_team_read on public.chat_messages;
drop policy if exists chat_messages_team_write on public.chat_messages;
drop policy if exists chat_messages_team_edit on public.chat_messages;
create policy chat_messages_owner on public.chat_messages for all to authenticated
  using (public.nx_can_chat(shop_id))
  with check (public.nx_can_chat(shop_id) and dir in ('out', 'note') and exists (select 1 from public.chat_threads t where t.id = thread_id and t.shop_id = chat_messages.shop_id));
drop policy if exists chat_tasks_team_read on public.chat_tasks;
drop policy if exists chat_tasks_team_write on public.chat_tasks;
drop policy if exists chat_tasks_team_edit on public.chat_tasks;
drop policy if exists chat_tasks_team_delete on public.chat_tasks;
create policy chat_tasks_team on public.chat_tasks for all to authenticated using (public.nx_can_chat(shop_id))
  with check (public.nx_can_chat(shop_id) and (thread_id is null or exists (select 1 from public.chat_threads t where t.id = thread_id and t.shop_id = chat_tasks.shop_id)));
drop policy if exists chat_quick_team_read on public.chat_quick;
drop policy if exists chat_quick_team_manage on public.chat_quick;
create policy chat_quick_team on public.chat_quick for all to authenticated using (public.nx_can_chat(shop_id)) with check (public.nx_can_chat(shop_id));
do $$ begin
  if exists (select 1 from pg_tables where schemaname = 'storage' and tablename = 'objects') then
    execute 'drop policy if exists nexo_media_team_insert on storage.objects';
    execute $p$create policy nexo_media_team_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'nexo-media' and public.nx_can_chat(public.nx_try_uuid((storage.foldername(name))[1])))$p$;
  end if;
end $$;
update public.shop_members set role = 'agente' where role in ('supervisor', 'lector');
delete from public.shop_invites where role in ('supervisor', 'lector') and used_at is null;
alter table public.shop_members drop constraint if exists shop_members_role_check;
alter table public.shop_members add constraint shop_members_role_check check (role in ('admin', 'agente'));
alter table public.shop_invites drop constraint if exists shop_invites_role_check;
alter table public.shop_invites add constraint shop_invites_role_check check (role in ('admin', 'agente')) not valid;
create or replace function public.nexo_invite_create(p_shop uuid, p_role text, p_name text) returns text
language plpgsql volatile security definer set search_path = public as $$
declare tok text; n int;
begin
  if public.nx_shop_role(p_shop) not in ('dueño', 'admin') then raise exception 'Solo el dueño o un administrador invita al equipo'; end if;
  if p_role not in ('admin', 'agente') then raise exception 'Rol no válido'; end if;
  if p_role = 'admin' and public.nx_shop_role(p_shop) <> 'dueño' then raise exception 'Solo el dueño crea administradores'; end if;
  select count(*) into n from public.shop_invites where shop_id = p_shop and used_at is null and expires_at > now();
  if n >= 30 then raise exception 'Tienes muchas invitaciones abiertas: borra alguna primero'; end if;
  select count(*) into n from public.shop_members where shop_id = p_shop;
  if n >= 50 then raise exception 'El equipo llegó al máximo de 50 personas'; end if;
  tok := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.shop_invites (shop_id, token_hash, role, name) values (p_shop, public.nx_sha(tok), p_role, left(btrim(coalesce(p_name, '')), 60));
  return tok;
end $$;

create or replace function public.nexo_member_remove(p_shop uuid, p_user uuid) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare me text; target text;
begin
  me := public.nx_shop_role(p_shop);
  select role into target from public.shop_members where shop_id = p_shop and user_id = p_user;
  if target is null then return false; end if;
  if not (p_user = auth.uid() or me = 'dueño' or (me = 'admin' and target = 'agente')) then raise exception 'Sin permiso'; end if;
  delete from public.shop_members where shop_id = p_shop and user_id = p_user;
  delete from public.shop_invites where shop_id = p_shop and created_by = p_user and used_at is null;
  update public.chat_threads set assignee = null where shop_id = p_shop and assignee = p_user;
  return true;
end $$;

create or replace function public.nexo_assignee_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.assignee is not null and new.assignee is distinct from old.assignee
     and not exists (select 1 from public.shops where id = new.shop_id and owner_id = new.assignee)
     and not exists (select 1 from public.shop_members where shop_id = new.shop_id and user_id = new.assignee) then
    raise exception 'Solo puedes asignar el chat a alguien del equipo';
  end if;
  return new;
end $$;
revoke execute on function public.nexo_assignee_check() from public, anon, authenticated;
drop function if exists public.nexo_member_role(uuid, uuid, text);
drop function if exists public.nx_shop_rank(uuid);
drop function if exists public.nx_role_rank(text);
commit;
