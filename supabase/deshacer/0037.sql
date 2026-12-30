-- Deshace 0037_coleccion_compartida.sql.
-- OJO: quien compartía su colección deja de hacerlo, y las invitaciones sin
-- contestar se pierden. Los discos no: cada uno sigue con los suyos.
-- El código publicado funciona igual sin ella: la colección sale sin compartir.
begin;
set local lock_timeout = '3s';
delete from public.notifications n using public.lists l
 where n.kind = 'invite' and n.actionable
   and l.id = n.list_id and l.kind = 'collection' and l.owner_id = n.user_id;

create or replace function public.block_user(target uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null or target is null or target = me
     or not exists (select 1 from profiles where id = target) then
    raise exception 'No se puede bloquear.' using errcode = 'RK001';
  end if;

  perform lock_pair(me, target);
  insert into blocks (blocker_id, blocked_id) values (me, target) on conflict do nothing;

  delete from follows
   where (follower_id = me and following_id = target)
      or (follower_id = target and following_id = me);
  delete from list_follows f using lists l
   where l.id = f.list_id
     and ((f.user_id = target and l.owner_id = me) or (f.user_id = me and l.owner_id = target));
  delete from list_likes k using lists l
   where l.id = k.list_id
     and ((k.user_id = target and l.owner_id = me) or (k.user_id = me and l.owner_id = target));
  delete from list_collaborators c using lists l
   where l.id = c.list_id
     and ((c.user_id = target and l.owner_id = me) or (c.user_id = me and l.owner_id = target));
  -- y las invitaciones sin contestar: aceptarlas ya no llevaría a ningún sitio
  delete from notifications n
   where n.kind = 'invite' and n.actionable
     and ((n.user_id = me and n.actor_id = target) or (n.user_id = target and n.actor_id = me));
end;
$$;

create or replace function public.notify_on_collab_add()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid;
begin
  if new.added_by is null or new.import_id is not null then
    return new;
  end if;
  select owner_id into owner from public.lists where id = new.list_id;

  insert into public.notifications (user_id, actor_id, kind, list_id, release_id)
  select p, new.added_by, 'added-to-list', new.list_id, new.release_id
  from (
    select owner as p
    union
    select c.user_id from public.list_collaborators c
      where c.list_id = new.list_id and c.status = 'accepted'
  ) people
  where p is not null and p <> new.added_by;

  return new;
end;
$$;

grant insert (list_id, user_id, invited_by) on public.list_collaborators to authenticated;
create policy "owner invites"
  on public.list_collaborators for insert
  with check (public.owns_list(list_id) and invited_by = auth.uid());

drop function public.leave_collection(uuid), public.refuse_collection_invite(uuid),
  public.accept_collection_invite(uuid), public.invite_to_collection(uuid),
  public.move_in_shared_collection(uuid, int), public.remove_from_shared_collection(uuid),
  public.add_to_shared_collection(uuid), public.shared_collection_releases(boolean),
  public.shared_collection_items(), public.collection_people(), public.shared_collection(),
  public.group_records(uuid), public.group_collections(uuid), public.drop_member(uuid),
  public.withdraw_invites(uuid[], uuid), public.group_of(uuid),
  public.lock_groups(), public.lock_groups_shared();
drop table public.collection_removals, public.collection_invites, public.collection_members, public.collection_groups;
drop function public.end_empty_group();
delete from public.daily_counts where what = 'collection-invite';
notify pgrst, 'reload schema';
commit;
