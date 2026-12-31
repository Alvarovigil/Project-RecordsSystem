-- ============================================================================
-- Rackr Club no se sigue ni se deja de seguir: está para todo el mundo.
--
-- Hasta ahora cada cuenta nueva la seguía (0008), y al ser una fila más se
-- podía quitar, contaba en «siguiendo» y salía entre las personas. Ahora la
-- cuenta oficial no aparece en `follows`, en ningún sentido:
--
--   · los números y las listas de seguidos salen bien sin acordarse de restarla;
--   · lo suyo llega a la Actividad porque es ella, no porque la sigas, así que
--     vuelve a llegarle a quien la dejó;
--   · seguirla no da error: no hace nada. La versión publicada sigue andando.
--
-- Y no se puede bloquear. Se reconoce por su id, que no cambia de manos; el
-- nombre sí. El mismo id está en lib/official.ts, y una prueba mira que coincidan.
--
-- Borra las filas de `follows` y los bloqueos donde esté ella. Se puede repetir.
-- Necesita 0034. Se deshace con supabase/deshacer/0038.sql.
-- ============================================================================

begin;
-- si hay algo largo en marcha, falla y se repite: no se hace esperar a la gente
set local lock_timeout = '3s';

create or replace function public.is_official(who uuid)
returns boolean language sql immutable
as $$ select who is not distinct from 'd2b6968d-8742-40bc-9f69-7f43ed8b9d86'::uuid $$;
comment on function public.is_official(uuid) is
  'La cuenta de Rackr Club, por id. El mismo que en lib/official.ts.';
grant execute on function public.is_official(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------- ni seguir ni bloquear --
drop trigger if exists profiles_follow_official on public.profiles;
drop function if exists public.follow_official_account();

create or replace function public.skip_official_follow()
returns trigger language plpgsql set search_path = public
as $$
begin
  if is_official(new.following_id) or is_official(new.follower_id) then
    return null;
  end if;
  return new;
end;
$$;
drop trigger if exists follows_skip_official on public.follows;
create trigger follows_skip_official
  before insert or update on public.follows
  for each row execute function public.skip_official_follow();

create or replace function public.refuse_official_block()
returns trigger language plpgsql set search_path = public
as $$
begin
  if is_official(new.blocked_id) then
    raise exception 'No se puede bloquear.' using errcode = 'RK015';
  end if;
  return new;
end;
$$;
drop trigger if exists blocks_refuse_official on public.blocks;
create trigger blocks_refuse_official
  before insert or update on public.blocks
  for each row execute function public.refuse_official_block();

delete from public.follows where public.is_official(following_id) or public.is_official(follower_id);
delete from public.blocks where public.is_official(blocked_id);

-- --------------------------------------------------------- recomendar -------
-- Como en 0028, por id.
create or replace function public.can_recommend_to(sender uuid, recipient uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select sender <> recipient
     and exists (select 1 from follows where follower_id = recipient and following_id = sender)
     and not is_official(sender)
     and not exists (select 1 from recommendation_settings where user_id = recipient and not accepts)
     and not blocked_between(sender, recipient);
$$;

-- ------------------------------------------------- personas sugeridas ------
-- Como en 0018, sin ella.
create or replace function public.people_for_me(max_rows int default 24)
returns table (
  id           uuid,
  username     citext,
  display_name text,
  avatar_url   text,
  bio          text,
  shared       int,
  mutuals      int,
  followers    int,
  covers       text[],
  chosen       boolean,
  verified     boolean
)
language sql
stable
as $$
  with me as (select auth.uid() as id),

  mine as (
    select distinct li.release_id
    from public.list_items li
    join public.lists l on l.id = li.list_id, me
    where l.owner_id = me.id
  ),

  followed as (
    select following_id as id from public.follows, me where follower_id = me.id
  ),

  shared as (
    select l.owner_id as id, count(distinct li.release_id)::int as n
    from public.list_items li
    join public.lists l on l.id = li.list_id
    where l.visibility = 'public'
      and li.release_id in (select release_id from mine)
    group by l.owner_id
  ),

  mutual as (
    select f.following_id as id, count(*)::int as n
    from public.follows f
    where f.follower_id in (select id from followed)
    group by f.following_id
  ),

  pop as (
    select following_id as id, count(*)::int as n
    from public.follows
    group by following_id
  ),

  picks as (
    select pp.user_id as id, array_agg(r.cover_url order by pp.position) as covers
    from public.profile_picks pp
    join public.releases r on r.id = pp.release_id
    where r.cover_url is not null
    group by pp.user_id
  )

  select p.id,
         p.username,
         p.display_name,
         p.avatar_url,
         p.bio,
         coalesce(s.n, 0),
         coalesce(m.n, 0),
         coalesce(pop.n, 0),
         coalesce(
           pk.covers,
           (
             select array_agg(c)
             from (
               select c, added
               from (
                 select distinct on (r.id)
                        r.cover_url as c,
                        li.added_at as added
                 from public.list_items li
                 join public.lists l2 on l2.id = li.list_id
                 join public.releases r on r.id = li.release_id
                 where l2.owner_id = p.id
                   and l2.visibility = 'public'
                   and r.cover_url is not null
                 order by r.id, li.added_at desc
               ) u
               order by added desc
               limit 3
             ) t
           )
         ),
         pk.covers is not null,
         p.verified
  from public.profiles p
  left join shared s on s.id = p.id
  left join mutual m on m.id = p.id
  left join pop on pop.id = p.id
  left join picks pk on pk.id = p.id, me
  where p.id is distinct from me.id
    -- la oficial no es alguien a quien seguir
    and not public.is_official(p.id)
    and not exists (select 1 from followed f where f.id = p.id)
  order by coalesce(s.n, 0) * 5
         + coalesce(m.n, 0) * 3
         + least(coalesce(pop.n, 0), 20) desc,
           p.created_at desc
  limit max_rows;
$$;

-- ----------------------------------------------------------- actividad ------
-- Como en 0029, y lo de Rackr Club le llega a todo el mundo.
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
    -- traer una colección no es una noticia por disco
    and li.import_id is null
    and l.owner_id <> me.id
    and not public.is_official(l.owner_id)
    and (
      exists (select 1 from followed f where f.id = l.owner_id)
      or exists (
        select 1 from public.list_follows lf
        where lf.user_id = me.id and lf.list_id = l.id
      )
    )

  union all

  -- Rackr Club, para todo el mundo. Solo sus racks: lo que mete en ellos entra
  -- también en su colección, y contarlo dos veces no dice nada. Y nunca más de
  -- la mitad, para que un día de muchos racks no tape a la gente que sigues.
  (select 'added',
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
   where public.is_official(l.owner_id)
     and l.owner_id <> me.id
     and l.visibility = 'public'
     and l.kind = 'custom'
     and li.import_id is null
   order by li.added_at desc
   limit max_rows / 2)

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
    and (public.is_official(l.owner_id)
         or exists (select 1 from followed f where f.id = l.owner_id))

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
      or (l.visibility = 'public' and (public.is_official(lf.user_id)
                                      or exists (select 1 from followed f where f.id = lf.user_id)))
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

revoke execute on function public.skip_official_follow(), public.refuse_official_block()
  from public, anon, authenticated;

notify pgrst, 'reload schema';

commit;
