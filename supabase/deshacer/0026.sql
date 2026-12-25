-- Deshace 0026_racks_con_enlace.sql: las funciones y políticas de 0003, 0004,
-- 0007, 0012 y 0020, tal como estaban.
begin;
create or replace function public.can_read_list(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.lists l
    where l.id = target
      and (l.visibility <> 'private' or l.owner_id = auth.uid())
  ) or exists (
    select 1 from public.list_collaborators c
    where c.list_id = target
      and c.user_id = auth.uid()
      and c.status = 'accepted'
  );
$$;

create or replace function public.friends_with_release(target_release uuid)
returns table (
  user_id     uuid,
  display_name text,
  username    citext,
  avatar_url  text,
  list_id     uuid,
  list_title  text
)
language sql
stable
as $$
  select distinct on (p.id)
         p.id, p.display_name, p.username, p.avatar_url, l.id, l.title
  from public.follows f
  join public.profiles p on p.id = f.following_id
  join public.lists l on l.owner_id = p.id and l.visibility <> 'private'
  join public.list_items li on li.list_id = l.id
  where f.follower_id = auth.uid()
    and li.release_id = target_release
  order by p.id, l.item_count desc;
$$;

drop policy if exists "sigues listas que puedes ver" on public.list_follows;
create policy "sigues listas que puedes ver"
  on public.list_follows for insert
  with check (user_id = auth.uid() and public.can_read_list(list_id));
drop policy if exists "seguidores de listas públicos" on public.list_follows;
create policy "seguidores de listas públicos"
  on public.list_follows for select using (true);

drop policy if exists "das me gusta como tú" on public.list_likes;
create policy "das me gusta como tú"
  on public.list_likes for insert
  with check (user_id = auth.uid() and public.can_read_list(list_id));
drop policy if exists "los me gusta se ven" on public.list_likes;
create policy "los me gusta se ven"
  on public.list_likes for select using (true);

drop function if exists public.rack_items_by_link(citext, text);
drop function if exists public.rack_by_link(citext, text);
drop function if exists public.can_open_list(uuid);
notify pgrst, 'reload schema';
commit;
