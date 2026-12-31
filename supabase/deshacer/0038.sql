-- Deshace 0038_cuenta_oficial.sql.
-- Todo el mundo vuelve a seguir a Rackr Club, también quien la hubiera dejado
-- antes. Los bloqueos que hubiera contra ella no vuelven.
-- El código publicado funciona igual sin ella.
begin;
set local lock_timeout = '3s';

drop trigger if exists follows_skip_official on public.follows;
drop trigger if exists blocks_refuse_official on public.blocks;

create or replace function public.can_recommend_to(sender uuid, recipient uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select sender <> recipient
     and exists (select 1 from follows where follower_id = recipient and following_id = sender)
     and not exists (select 1 from profiles where id = sender and username = 'rackrclub')
     and not exists (select 1 from recommendation_settings where user_id = recipient and not accepts)
     and not blocked_between(sender, recipient);
$$;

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
    and not exists (select 1 from followed f where f.id = p.id)
  order by coalesce(s.n, 0) * 5
         + coalesce(m.n, 0) * 3
         + least(coalesce(pop.n, 0), 20) desc,
           p.created_at desc
  limit max_rows;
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
    -- traer una colección no es una noticia por disco
    and li.import_id is null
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

create or replace function public.follow_official_account()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  official uuid;
begin
  select id into official from public.profiles where username = 'rackrclub';

  -- y nunca a sí misma, que es lo que pasaría al crear la propia cuenta
  if official is not null and official <> new.id then
    insert into public.follows (follower_id, following_id)
    values (new.id, official)
    on conflict do nothing;
  end if;

  return new;
end;
$$;
drop trigger if exists profiles_follow_official on public.profiles;
create trigger profiles_follow_official
  after insert on public.profiles
  for each row execute function public.follow_official_account();

-- sin avisar: nadie ha empezado a seguirla hoy
alter table public.follows disable trigger follows_notify;
insert into public.follows (follower_id, following_id)
select p.id, o.id
  from public.profiles p
 cross join (select id from public.profiles where username = 'rackrclub') o
 where p.id <> o.id
on conflict do nothing;
alter table public.follows enable trigger follows_notify;

drop function if exists public.skip_official_follow();
drop function if exists public.refuse_official_block();
drop function if exists public.is_official(uuid);

notify pgrst, 'reload schema';
commit;
