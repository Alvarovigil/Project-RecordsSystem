-- Deshace 0029_traer_tu_coleccion.sql.
-- Los discos traídos se quedan; se pierde de qué importación vino cada uno, así
-- que ya no se podrán deshacer y sí saldrán en la actividad.
begin;
create or replace function public.notify_on_collab_add()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid;
begin
  if new.added_by is null then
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

create or replace function public.activity_for_me(max_rows int default 160)
returns table (
  kind            text,
  at              timestamptz,
  actor_id        uuid,
  actor_name      text,
  actor_handle    citext,
  actor_avatar    text,
  list_id         uuid,
  list_title      text,
  list_slug       text,
  list_owner_id   uuid,
  list_owner_handle citext,
  target_id       uuid,
  target_name     text,
  target_handle   citext,
  target_avatar   text,
  release_slug    text,
  release_title   text,
  release_artist  text,
  release_cover   text,
  mine            boolean
)
language sql
stable
as $$
  with me as (select auth.uid() as id),
  followed as (
    select following_id as id from public.follows, me
    where follower_id = me.id
  )

  select 'added'::text,
         li.added_at,
         p.id, p.display_name, p.username, p.avatar_url,
         l.id, l.title, l.slug, l.owner_id, p.username,
         null::uuid, null::text, null::citext, null::text,
         r.slug, r.title, r.artist, r.cover_url,
         false
  from public.list_items li
  join public.lists l on l.id = li.list_id
  join public.profiles p on p.id = l.owner_id
  join public.releases r on r.id = li.release_id, me
  where l.visibility = 'public'
    and l.owner_id <> me.id
    and (
      exists (select 1 from followed f where f.id = l.owner_id)
      or exists (
        select 1 from public.list_follows lf
        where lf.user_id = me.id and lf.list_id = l.id
      )
    )

  union all

  select 'list-created',
         l.created_at,
         p.id, p.display_name, p.username, p.avatar_url,
         l.id, l.title, l.slug, l.owner_id, p.username,
         null, null, null, null,
         null, null, null, null,
         false
  from public.lists l
  join public.profiles p on p.id = l.owner_id, me
  where l.visibility = 'public'
    and l.kind = 'custom'
    and l.owner_id <> me.id
    and exists (select 1 from followed f where f.id = l.owner_id)

  union all

  select 'list-saved',
         lf.created_at,
         p.id, p.display_name, p.username, p.avatar_url,
         l.id, l.title, l.slug, l.owner_id, owner.username,
         null, null, null, null,
         null, null, null, null,
         l.owner_id = me.id
  from public.list_follows lf
  join public.lists l on l.id = lf.list_id
  join public.profiles p on p.id = lf.user_id
  join public.profiles owner on owner.id = l.owner_id, me
  where lf.user_id <> me.id
    and (
      l.owner_id = me.id
      or (l.visibility = 'public' and exists (select 1 from followed f where f.id = lf.user_id))
    )

  union all

  -- ------------------------------------------------------ me gusta ----
  select 'list-liked',
         ll.created_at,
         p.id, p.display_name, p.username, p.avatar_url,
         l.id, l.title, l.slug, l.owner_id, owner.username,
         null, null, null, null,
         null, null, null, null,
         true
  from public.list_likes ll
  join public.lists l on l.id = ll.list_id
  join public.profiles p on p.id = ll.user_id
  join public.profiles owner on owner.id = l.owner_id, me
  where ll.user_id <> me.id
    and l.owner_id = me.id

  union all

  select 'followed',
         f.created_at,
         p.id, p.display_name, p.username, p.avatar_url,
         null, null, null, null, null,
         t.id, t.display_name, t.username, t.avatar_url,
         null, null, null, null,
         f.following_id = me.id
  from public.follows f
  join public.profiles p on p.id = f.follower_id
  join public.profiles t on t.id = f.following_id, me
  where f.follower_id <> me.id
    and (
      f.following_id = me.id
      or exists (select 1 from followed fo where fo.id = f.follower_id)
    )

  order by 2 desc
  limit max_rows;
$$;

drop function if exists public.undo_import(uuid);
drop function if exists public.last_import();
drop function if exists public.stop_import(uuid);
drop function if exists public.unclaim_import_items(uuid, bigint[]);
drop function if exists public.claim_import_items(uuid, int);
drop function if exists public.advance_import(uuid);
drop function if exists public.start_import(text, bigint[]);
drop function if exists public.preview_import(text, bigint[]);
drop function if exists public.clean_import_ids(bigint[]);
drop function if exists public.import_status(uuid);
drop trigger if exists list_items_in_line on public.list_items;
drop trigger if exists list_items_out_in_line on public.list_items;
drop function if exists public.list_items_in_line();
drop function if exists public.lock_library(uuid);
drop index if exists public.list_items_import_idx;
alter table public.list_items drop column if exists import_id;
drop table if exists public.import_items;
drop table if exists public.imports;
notify pgrst, 'reload schema';
commit;
