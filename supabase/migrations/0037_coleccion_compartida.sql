-- ============================================================================
-- Compartir la colección.
--
-- Quienes la comparten ven una sola: la unión de las suyas, sin repetir disco.
-- La unión se hace al leer. Cada uno guarda sus filas en su colección, así que
-- al dejarlo se queda con lo que tenía y con lo que ha añadido.
--
--   · un grupo, y cada persona en uno como mucho (la clave es la persona);
--   · añadir escribe en la tuya; quitar, en la de todos los que lo tengan;
--   · volver a añadir lo que acabas de quitar lo deja como estaba, también en
--     la colección de los demás: si no, «Deshacer» cambiaría de dueño el disco;
--   · el orden que se hace a mano es del grupo y no toca el de nadie;
--   · compartir no cambia qué ve una visita: ninguna política de `lists` ni de
--     `list_items` sabe que esto existe. Todo pasa por las funciones de aquí.
--
-- A un rack ya no se invita a nadie. Lo aceptado sigue, y se puede salir.
--
-- Las invitaciones sin contestar que hubiera a una colección (no a un rack)
-- pasan a ser de estas. Lo demás no se toca.
--
-- Necesita 0034. Va ANTES de publicar el código. Se deshace con
-- supabase/deshacer/0037.sql.
-- ============================================================================

begin;
-- si hay algo largo en marcha, falla y se repite: no se hace esperar a la gente
set local lock_timeout = '3s';

create table public.collection_groups (
  id         uuid primary key default gen_random_uuid(),
  -- el orden hecho a mano; lo que no esté aquí va detrás, según entró
  sequence   uuid[] not null default '{}',
  created_at timestamptz not null default now()
);
create table public.collection_members (
  user_id   uuid primary key references public.profiles(id) on delete cascade,
  group_id  uuid not null references public.collection_groups(id) on delete cascade,
  joined_at timestamptz not null default now()
);
create index collection_members_group_idx on public.collection_members (group_id);

create table public.collection_invites (
  inviter_id uuid not null references public.profiles(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (inviter_id, user_id),
  check (inviter_id <> user_id)
);
create index collection_invites_user_idx on public.collection_invites (user_id);

-- Lo quitado hace menos de un día, para poder dejarlo donde estaba.
create table public.collection_removals (
  group_id   uuid not null references public.collection_groups(id) on delete cascade,
  list_id    uuid not null references public.lists(id) on delete cascade,
  release_id uuid not null references public.releases(id) on delete cascade,
  position   int not null,
  note       text not null,
  added_at   timestamptz not null,
  added_by   uuid,
  import_id  uuid,
  removed_by uuid not null references public.profiles(id) on delete cascade,
  removed_at timestamptz not null default now(),
  primary key (list_id, release_id)
);
create index collection_removals_group_idx on public.collection_removals (group_id);

-- Sin políticas: desde la app no se leen ni se escriben más que por las funciones.
alter table public.collection_groups   enable row level security;
alter table public.collection_members  enable row level security;
alter table public.collection_invites  enable row level security;
alter table public.collection_removals enable row level security;
revoke all on public.collection_groups, public.collection_members,
  public.collection_invites, public.collection_removals from anon, authenticated;
grant all on public.collection_groups, public.collection_members,
  public.collection_invites, public.collection_removals to service_role;

-- ----------------------------------------------------------- por dentro ----
-- Entrar y salir de un grupo va en fila; añadir y quitar discos, a la vez entre
-- sí pero nunca mientras alguien entra o sale.
create function public.lock_groups()
returns void language sql set search_path = public
as $$ select pg_advisory_xact_lock(37) $$;
create function public.lock_groups_shared()
returns void language sql set search_path = public
as $$ select pg_advisory_xact_lock_shared(37) $$;

create function public.group_of(who uuid)
returns uuid language sql stable security definer set search_path = public
as $$ select group_id from collection_members where user_id = who $$;

-- las colecciones de su grupo; ninguna si no comparte
create function public.group_collections(who uuid)
returns table (list_id uuid, owner_id uuid)
language sql stable security definer set search_path = public
as $$
  select l.id, l.owner_id
  from collection_members m
  join lists l on l.owner_id = m.user_id and l.kind = 'collection'
  where m.group_id = group_of(who);
$$;

-- retira invitaciones, con su aviso: ya no hay nada que contestar
create function public.withdraw_invites(inviters uuid[], person uuid default null)
returns void language sql security definer set search_path = public
as $$
  with gone as (
    delete from collection_invites
     where inviter_id = any (inviters) and (person is null or user_id = person)
    returning inviter_id, user_id
  )
  delete from notifications n using gone g, lists l
   where n.kind = 'invite' and n.actionable
     and n.user_id = g.user_id and n.actor_id = g.inviter_id
     and l.id = n.list_id and l.kind = 'collection' and l.owner_id = g.user_id;
$$;

create function public.drop_member(who uuid)
returns void language plpgsql security definer set search_path = public
as $$
begin
  delete from collection_members where user_id = who;
  perform withdraw_invites(array[who]);
end;
$$;

-- Uno solo no comparte con nadie. También al borrarse una cuenta.
create function public.end_empty_group()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if (select count(*) from collection_members where group_id = old.group_id) < 2 then
    delete from collection_groups where id = old.group_id;
  end if;
  return null;
end;
$$;
create trigger collection_members_end_group
  after delete on public.collection_members
  for each row execute function public.end_empty_group();

-- ------------------------------------------------------------ con quién ----
create function public.shared_collection()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'list', (select list_id from group_collections(auth.uid()) where owner_id = auth.uid()),
    'count', (select count(distinct li.release_id)
              from list_items li join group_collections(auth.uid()) c on c.list_id = li.list_id),
    'people', (select jsonb_agg(jsonb_build_object(
                 'id', p.id, 'username', p.username, 'display_name', p.display_name, 'avatar_url', p.avatar_url)
                 order by m.joined_at, p.id)
               from collection_members m join profiles p on p.id = m.user_id
               where m.group_id = group_of(auth.uid()) and m.user_id <> auth.uid()))
  where group_of(auth.uid()) is not null;
$$;

-- los demás, y las invitaciones sin contestar de cualquiera del grupo
create function public.collection_people()
returns table (id uuid, username citext, display_name text, avatar_url text, since timestamptz, pending boolean)
language sql stable security definer set search_path = public
as $$
  select p.id, p.username, p.display_name, p.avatar_url, x.since, x.pending
  from (
    select m.user_id, m.joined_at as since, false as pending
    from collection_members m
    where m.group_id = group_of(auth.uid()) and m.user_id <> auth.uid()
    union all
    select i.user_id, min(i.created_at), true
    from collection_invites i
    where i.inviter_id = auth.uid()
       or i.inviter_id in (select user_id from collection_members where group_id = group_of(auth.uid()))
    group by i.user_id
  ) x
  join profiles p on p.id = x.user_id
  order by x.pending, x.since, p.id;
$$;

-- --------------------------------------------------------- los discos ------
-- Cada disco una vez. Cada colección conserva su orden y se intercalan por
-- cuándo entró cada uno: «reach» es la fecha más alta vista hasta ahí.
create function public.group_records(who uuid)
returns table (release_id uuid, owner_id uuid, added_at timestamptz, place bigint)
language sql stable security definer set search_path = public
as $$
  with every as (
    select li.release_id, c.owner_id, li.list_id, li.position, li.added_at,
           max(li.added_at) over (partition by li.list_id order by li.position, li.release_id) as reach
    from list_items li join group_collections(who) c on c.list_id = li.list_id
  ),
  once as (
    select distinct on (e.release_id) e.*
    from every e order by e.release_id, e.reach, e.list_id
  )
  select o.release_id, o.owner_id, o.added_at,
         row_number() over (order by s.n nulls last, o.reach, o.list_id, o.position, o.release_id)
  from once o
  left join (
    select u.id, min(u.n) as n
    from collection_groups g, unnest(g.sequence) with ordinality u(id, n)
    where g.id = group_of(who) group by u.id
  ) s on s.id = o.release_id;
$$;

-- De un viaje y en orden: [slug, id, de quién, cuándo]. Sin compartir, null.
create function public.shared_collection_items()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'list', (select list_id from group_collections(auth.uid()) where owner_id = auth.uid()),
    'items', coalesce((
      select jsonb_agg(jsonb_build_array(r.slug, r.id, g.owner_id, g.added_at) order by g.place)
      from group_records(auth.uid()) g join releases r on r.id = g.release_id), '[]'))
  where group_of(auth.uid()) is not null;
$$;

create function public.shared_collection_releases(others_only boolean default false)
returns setof public.releases
language sql stable security definer set search_path = public
as $$
  select r.* from releases r
  where r.id in (
    select li.release_id
    from list_items li join group_collections(auth.uid()) c on c.list_id = li.list_id
    where not others_only or c.owner_id <> auth.uid());
$$;

-- Devuelve false si no compartes: entonces es una colección normal.
create function public.add_to_shared_collection(release uuid)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  mine uuid;
  was record;
  back boolean := false;
begin
  perform lock_groups_shared();
  if me is null or group_of(me) is null then
    return false;
  end if;
  perform lock_library(user_id) from (
    select user_id from collection_members where group_id = group_of(me) order by user_id) m;
  select list_id into mine from group_collections(me) where owner_id = me;

  -- lo quitaste tú hace un momento: vuelve a donde estaba, y no es noticia
  perform set_config('rackr.quiet', '1', true);
  for was in
    delete from collection_removals r
     where r.group_id = group_of(me) and r.release_id = release and r.removed_by = me
       and r.removed_at > now() - interval '1 day'
    returning r.*
  loop
    insert into list_items (list_id, release_id, position, note, added_at, import_id)
    values (was.list_id, release, was.position, was.note, was.added_at,
            (select id from imports where id = was.import_id))
    on conflict do nothing;
    if found then
      -- al entrar se firma con la sesión (0020), y este no lo pusiste tú
      update list_items set added_by = (select id from profiles where id = was.added_by)
       where list_id = was.list_id and release_id = release;
    end if;
    back := true;
  end loop;
  perform set_config('rackr.quiet', '', true);

  -- nada más: si además lo tenías en deseos, deshacer no te lo quita de ahí
  if not back then
    insert into list_items (list_id, release_id, position)
    values (mine, release, (select coalesce(max(position) + 1, 0) from list_items where list_id = mine))
    on conflict do nothing;
  end if;
  return true;
end;
$$;

create function public.remove_from_shared_collection(release uuid)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  circle uuid;
begin
  perform lock_groups_shared();
  circle := group_of(me);
  if circle is null then
    return false;
  end if;
  perform lock_library(user_id) from (
    select user_id from collection_members where group_id = circle order by user_id) m;

  delete from collection_removals where group_id = circle and removed_at < now() - interval '1 day';
  with gone as (
    delete from list_items li using group_collections(me) c
     where li.list_id = c.list_id and li.release_id = release
    returning li.*
  )
  insert into collection_removals (group_id, list_id, release_id, position, note, added_at, added_by, import_id, removed_by)
  select circle, g.list_id, g.release_id, g.position, g.note, g.added_at, g.added_by, g.import_id, me from gone g
  on conflict (list_id, release_id) do update
    set group_id = excluded.group_id, position = excluded.position, note = excluded.note,
        added_at = excluded.added_at, added_by = excluded.added_by, import_id = excluded.import_id,
        removed_by = excluded.removed_by, removed_at = now();
  return true;
end;
$$;

-- Mover uno. `to_place` cuenta desde 0, como en la pantalla.
create function public.move_in_shared_collection(release uuid, to_place int)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  circle uuid;
  others uuid[];
begin
  perform lock_groups_shared();
  -- dos que mueven a la vez: uno detrás de otro
  select id into circle from collection_groups where id = group_of(auth.uid()) for update;
  if circle is null then
    return false;
  end if;
  if not exists (select 1 from group_records(auth.uid()) where release_id = release) then
    raise exception 'Ese disco no está.' using errcode = 'RK014';
  end if;
  select coalesce(array_agg(release_id order by place), '{}') into others
    from group_records(auth.uid()) where release_id <> release;
  to_place := least(greatest(to_place, 0), cardinality(others));
  update collection_groups
     set sequence = others[1:to_place] || release || others[to_place + 1:]
   where id = circle;
  return true;
end;
$$;

-- --------------------------------------------------- invitar y contestar ---
-- ok · already · pending · waiting (te ha invitado a ti) · busy · full · limit · unavailable
create function public.invite_to_collection(person uuid)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  circle uuid[];
begin
  if me is null then
    raise exception 'Hace falta una cuenta.' using errcode = '42501';
  end if;
  perform lock_groups();
  select array_agg(user_id) into circle from collection_members where group_id = group_of(me);
  circle := coalesce(circle, array[me]);

  if person is null or person = me or not exists (select 1 from profiles where id = person)
     -- sin decir por qué: eso solo lo sabe quien bloquea
     or exists (select 1 from unnest(circle) c where blocked_between(c, person)) then
    return 'unavailable';
  end if;
  if person = any (circle) then return 'already'; end if;
  if group_of(person) is not null then return 'busy'; end if;
  if exists (select 1 from collection_invites where inviter_id = any (circle) and user_id = person) then
    return 'pending';
  end if;
  if cardinality(circle) = 1
     and exists (select 1 from collection_invites where inviter_id = person and user_id = me) then
    return 'waiting';
  end if;
  if cardinality(circle) >= 10 then return 'full'; end if;
  if not spend_daily(me, 'collection-invite', 20) then return 'limit'; end if;

  insert into collection_invites (inviter_id, user_id) values (me, person);
  -- el aviso apunta a la colección de quien lo recibe: la otra puede ser
  -- privada, y una invitación no da para ver ni cómo se llama
  insert into notifications (user_id, actor_id, kind, list_id, actionable)
  select person, me, 'invite', l.id, true from lists l where l.owner_id = person and l.kind = 'collection';
  return 'ok';
end;
$$;

-- ok · gone · busy · full · unavailable
create function public.accept_collection_invite(inviter uuid)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  circle uuid;
begin
  perform lock_groups();
  if me is null or not exists (
    select 1 from collection_invites where inviter_id = inviter and user_id = me) then
    return 'gone';
  end if;
  circle := group_of(inviter);
  if group_of(me) is not null then return 'busy'; end if;
  if exists (select 1 from collection_members where group_id = circle and blocked_between(user_id, me))
     or blocked_between(inviter, me) then
    return 'unavailable';
  end if;
  if (select count(*) from collection_members where group_id = circle) >= 10 then return 'full'; end if;

  if circle is null then
    insert into collection_groups default values returning id into circle;
    insert into collection_members (user_id, group_id) values (inviter, circle);
  end if;
  insert into collection_members (user_id, group_id) values (me, circle);

  -- las que mandaste eran a tu colección, no a la de este grupo
  perform withdraw_invites(array[me]);
  delete from collection_invites i
   where i.user_id = me and i.inviter_id in (select user_id from collection_members where group_id = circle);
  update notifications n set actionable = false, read_at = coalesce(read_at, now())
    from lists l
   where n.user_id = me and n.kind = 'invite' and n.actionable
     and l.id = n.list_id and l.kind = 'collection' and l.owner_id = me
     and n.actor_id in (select user_id from collection_members where group_id = circle);
  return 'ok';
end;
$$;

create function public.refuse_collection_invite(inviter uuid)
returns void language sql security definer set search_path = public
as $$ delete from collection_invites where inviter_id = inviter and user_id = auth.uid(); $$;

-- Sacar a alguien, retirarle la invitación o, contigo, salir. Solo en tu grupo.
create function public.leave_collection(person uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  circle uuid[];
begin
  if me is null then
    raise exception 'Hace falta una cuenta.' using errcode = '42501';
  end if;
  perform lock_groups();
  select array_agg(user_id) into circle from collection_members where group_id = group_of(me);
  if person = any (circle) then
    perform drop_member(person);
  elsif person is not null then
    perform withdraw_invites(coalesce(circle, array[me]), person);
  end if;
end;
$$;

-- -------------------------------------------------------------- bloquear ---
-- Como en 0027, y además no se comparte colección con quien se bloquea: sale
-- la persona bloqueada, y quien bloquea sigue con los demás.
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

  perform lock_groups();
  if group_of(me) = group_of(target) then
    perform drop_member(target);
  end if;
  delete from collection_invites
   where (inviter_id = me and user_id = target) or (inviter_id = target and user_id = me);

  -- y las invitaciones sin contestar: aceptarlas ya no llevaría a ningún sitio
  delete from notifications n
   where n.kind = 'invite' and n.actionable
     and ((n.user_id = me and n.actor_id = target) or (n.user_id = target and n.actor_id = me));
end;
$$;

-- --------------------------------------------------------------- avisos ----
-- Como en 0029, y además: quien comparte la colección se entera de lo que
-- entra nuevo. Si alguno ya lo tenía, no es nuevo.
create or replace function public.notify_on_collab_add()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid;
  what list_kind;
begin
  if new.added_by is null or new.import_id is not null
     or coalesce(current_setting('rackr.quiet', true), '') = '1' then
    return new;
  end if;
  select owner_id, kind into owner, what from public.lists where id = new.list_id;

  insert into public.notifications (user_id, actor_id, kind, list_id, release_id)
  select p, new.added_by, 'added-to-list', new.list_id, new.release_id
  from (
    select owner as p
    union
    select c.user_id from public.list_collaborators c
      where c.list_id = new.list_id and c.status = 'accepted'
  ) people
  where p is not null and p <> new.added_by;

  if what = 'collection' and new.added_by = owner and not exists (
    select 1 from group_collections(owner) c
    join list_items li on li.list_id = c.list_id
    where c.owner_id <> owner and li.release_id = new.release_id) then
    -- con la colección de quien lo recibe, que es la que puede abrir
    insert into public.notifications (user_id, actor_id, kind, list_id, release_id)
    select c.owner_id, owner, 'added-to-list', c.list_id, new.release_id
    from group_collections(owner) c where c.owner_id <> owner;
  end if;

  return new;
end;
$$;

-- ----------------------------------------------- a un rack ya no se invita --
drop policy if exists "owner invites" on public.list_collaborators;
revoke insert on public.list_collaborators from anon, authenticated;
revoke insert (list_id, user_id, invited_by) on public.list_collaborators from anon, authenticated;

-- ---------------------------------- las que había a una colección, aquí ----
insert into public.collection_invites (inviter_id, user_id, created_at)
select l.owner_id, c.user_id, c.created_at
from public.list_collaborators c join public.lists l on l.id = c.list_id
where l.kind = 'collection' and c.status = 'pending' and c.user_id <> l.owner_id
on conflict do nothing;
update public.notifications n
   set list_id = (select id from public.lists where owner_id = n.user_id and kind = 'collection')
  from public.lists l
 where l.id = n.list_id and l.kind = 'collection' and l.owner_id = n.actor_id
   and n.kind = 'invite' and n.actionable
   and exists (select 1 from public.collection_invites i where i.inviter_id = n.actor_id and i.user_id = n.user_id);
delete from public.list_collaborators c using public.lists l
 where l.id = c.list_id and l.kind = 'collection' and c.status = 'pending';

-- ------------------------------------------------------- quién puede qué ---
revoke execute on function
  public.lock_groups(), public.lock_groups_shared(), public.group_of(uuid),
  public.group_collections(uuid), public.group_records(uuid),
  public.withdraw_invites(uuid[], uuid), public.drop_member(uuid), public.end_empty_group(),
  public.shared_collection(), public.collection_people(), public.shared_collection_items(),
  public.shared_collection_releases(boolean),
  public.add_to_shared_collection(uuid), public.remove_from_shared_collection(uuid),
  public.move_in_shared_collection(uuid, int),
  public.invite_to_collection(uuid), public.accept_collection_invite(uuid),
  public.refuse_collection_invite(uuid), public.leave_collection(uuid)
  from public, anon, authenticated;
grant execute on function
  public.shared_collection(), public.collection_people(), public.shared_collection_items(),
  public.shared_collection_releases(boolean),
  public.add_to_shared_collection(uuid), public.remove_from_shared_collection(uuid),
  public.move_in_shared_collection(uuid, int),
  public.invite_to_collection(uuid), public.accept_collection_invite(uuid),
  public.refuse_collection_invite(uuid), public.leave_collection(uuid)
  to authenticated;

notify pgrst, 'reload schema';

commit;
