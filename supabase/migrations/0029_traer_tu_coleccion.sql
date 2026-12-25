-- ============================================================================
-- Traer tu colección desde un archivo.
--
-- El navegador manda números de disco y nada más. Aquí se apunta la lista, y
-- la importación avanza a trozos: los discos que ya están en Rackr entran de
-- golpe y los demás los va leyendo el servidor del catálogo, al ritmo que deja.
-- Como lo pendiente está guardado, se puede cerrar y seguir otro día.
--
-- Reglas:
--   · una a la vez por cuenta, y veinte al día;
--   · lo que ya tienes no se toca, y un deseo que ya tienes no entra (meterlo
--     en Deseos lo sacaría de tu colección, 0002);
--   · trayendo deseos, el rack de Deseos pasa a ser privado, y así se queda;
--   · cada disco lleva apuntado de qué importación vino: no sale en la
--     actividad de quien te sigue, y se puede deshacer;
--   · deshacer no quita lo que ya has usado (en un rack tuyo, en «tus tres» o
--     con algo apuntado en tu copia).
--
-- Necesita 0027 y SUPABASE_SERVICE_ROLE_KEY. No cambia datos. Se deshace con
-- supabase/deshacer/0029.sql.
-- ============================================================================

begin;
-- si hay algo largo en marcha, falla y se repite: no se hace esperar a la gente
set local lock_timeout = '3s';

create table public.imports (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  target      text not null check (target in ('collection', 'wishlist')),
  state       text not null default 'running' check (state in ('running', 'done', 'undone')),
  created_at  timestamptz not null default now(),
  finished_at timestamptz
);
create unique index imports_one_running on public.imports (user_id) where state = 'running';
create index imports_user_idx on public.imports (user_id, created_at desc);

create table public.import_items (
  import_id  uuid not null references public.imports(id) on delete cascade,
  discogs_id bigint not null,
  position   int not null,
  state      text not null default 'pending'
             check (state in ('pending', 'added', 'already', 'not_vinyl', 'failed')),
  -- estaba en Deseos: al deshacer vuelve con su fecha y su nota, no como nuevo
  wished_at  timestamptz,
  wish_note  text,
  release_id uuid references public.releases(id) on delete set null,
  attempts   int not null default 0,
  claimed_at timestamptz,
  primary key (import_id, discogs_id)
);
create index import_items_pending_idx
  on public.import_items (import_id, position) where state = 'pending';
create index import_items_release_idx on public.import_items (release_id) where release_id is not null;

-- Se leen y se escriben solo por las funciones de abajo.
alter table public.imports enable row level security;
alter table public.import_items enable row level security;
create policy "tus importaciones son tuyas"
  on public.imports for select using (user_id = auth.uid());
revoke all on public.imports, public.import_items from anon, authenticated;
grant select on public.imports to authenticated;
grant all on public.imports, public.import_items to service_role;

alter table public.list_items
  add column import_id uuid references public.imports(id) on delete set null;
create index list_items_import_idx on public.list_items (import_id) where import_id is not null;

-- Los cambios en los discos de una misma persona van en fila. Sin esto, mover
-- un disco a mano mientras se trae o se deshace una colección podía fallar, o
-- dejar el disco en Deseos y en la colección a la vez (0002 no ve lo que otro
-- está escribiendo en ese momento).
create function public.lock_library(owner uuid)
returns void
language sql
set search_path = public
as $$
  select pg_advisory_xact_lock(hashtextextended(owner::text, 29));
$$;
create function public.list_items_in_line()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform lock_library(auth.uid());
    return null;
  end if;
  perform lock_library((select owner_id from lists where id = new.list_id));
  return new;
end;
$$;
create trigger list_items_in_line
  before insert on public.list_items
  for each row execute function public.list_items_in_line();
-- Al quitar, antes de la primera fila: por fila ya la tendría cogida, y se
-- esperarían el uno al otro. Lo que borra otro trigger o una cascada no espera.
create trigger list_items_out_in_line
  before delete on public.list_items
  for each statement when (pg_trigger_depth() = 0)
  execute function public.list_items_in_line();

-- Quien edita contigo no recibe un aviso por cada disco que traes.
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

-- ----------------------------------------------------------- por dentro ----
create function public.import_status(target uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', i.id, 'target', i.target, 'state', i.state, 'startedAt', i.created_at,
    'total', count(t.discogs_id),
    'pending', count(*) filter (where t.state = 'pending'),
    -- de los pendientes, los que ya están en el catálogo
    'ready', count(*) filter (where t.state = 'pending'
      and exists (select 1 from releases r where r.discogs_id = t.discogs_id)),
    'added', count(*) filter (where t.state = 'added'),
    'already', count(*) filter (where t.state = 'already'),
    'notVinyl', count(*) filter (where t.state = 'not_vinyl'),
    'failed', count(*) filter (where t.state = 'failed'))
  from imports i
  left join import_items t on t.import_id = i.id
  where i.id = $1 and i.user_id = auth.uid()
  group by i.id;
$$;

create function public.clean_import_ids(ids bigint[])
returns table (discogs_id bigint, place int)
language plpgsql
immutable
set search_path = public
as $$
begin
  if coalesce(cardinality(ids), 0) not between 1 and 5000 then
    raise exception 'La lista está vacía o es demasiado larga.' using errcode = 'RK011';
  end if;
  return query
    select u.id, min(u.n)::int from unnest(ids) with ordinality as u(id, n)
    where u.id > 0 group by u.id;
end;
$$;

-- ----------------------------------------------------------- vista previa --
create function public.preview_import(target text, ids bigint[])
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with asked as (select c.discogs_id from clean_import_ids(ids) c),
  mine as (
    select r.discogs_id,
           bool_or(l.kind = 'collection') as owned,
           bool_or(l.kind = 'wishlist') as wished
    from list_items li
    join lists l on l.id = li.list_id and l.owner_id = auth.uid()
    join releases r on r.id = li.release_id
    where r.discogs_id in (select a.discogs_id from asked a)
    group by r.discogs_id
  ),
  sorted as (
    select a.discogs_id,
           case when $1 = 'collection' then coalesce(m.owned, false)
                else m.discogs_id is not null end as already,
           coalesce(m.wished, false) as wished,
           exists (select 1 from releases r where r.discogs_id = a.discogs_id) as here
    from asked a left join mine m using (discogs_id)
  )
  select jsonb_build_object(
    'total', count(*),
    'already', count(*) filter (where already),
    'ready', count(*) filter (where not already and here),
    'toFetch', count(*) filter (where not here),
    -- al ritmo de lib/import-server.ts
    'minutes', ceil(count(*) filter (where not here) / 15.0),
    'fromWishlist', count(*) filter (where $1 = 'collection' and wished and not already),
    'makesWishlistPrivate', $1 = 'wishlist' and exists (
      select 1 from lists where owner_id = auth.uid() and kind = 'wishlist' and visibility <> 'private'))
  from sorted;
$$;

-- ---------------------------------------------------------------- empezar --
create function public.start_import(target text, ids bigint[])
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  made uuid;
begin
  if me is null then
    raise exception 'Hace falta una cuenta.' using errcode = '42501';
  end if;
  if start_import.target is null or start_import.target not in ('collection', 'wishlist') then
    raise exception 'No se sabe qué traer.' using errcode = 'RK011';
  end if;

  if not spend_daily(me, 'import', 20) then
    raise exception 'Demasiadas por hoy.' using errcode = 'RK013';
  end if;
  begin
    insert into imports (user_id, target) values (me, start_import.target) returning id into made;
  exception when unique_violation then
    raise exception 'Ya hay una importación a medias.' using errcode = 'RK010';
  end;
  insert into import_items (import_id, discogs_id, position)
    select made, c.discogs_id, c.place from clean_import_ids(ids) c;
  if not found then
    raise exception 'La lista está vacía.' using errcode = 'RK011';
  end if;

  if start_import.target = 'wishlist' then
    update lists set visibility = 'private'
     where owner_id = me and kind = 'wishlist' and visibility <> 'private';
  end if;
  return import_status(made);
end;
$$;

-- ---------------------------------------------------------------- avanzar --
-- Mete los discos pendientes que ya están en el catálogo, hasta doscientos.
create function public.advance_import(target uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  job imports%rowtype;
  rack uuid;
  next_position int;
  it record;
  owned boolean;
  was_wished_at timestamptz;
  was_note text;
  verdict text;
begin
  select * into job from imports where id = advance_import.target and user_id = me for update;
  if job.id is null then
    raise exception 'Esa importación no está.' using errcode = 'RK012';
  end if;
  if job.state <> 'running' then
    return import_status(job.id);
  end if;
  perform lock_library(me);

  select id into rack from lists where owner_id = me and kind::text = job.target;
  select coalesce(max(position) + 1, 0) into next_position from list_items where list_id = rack;

  for it in
    select t.discogs_id, r.id as release_id
    from import_items t join releases r on r.discogs_id = t.discogs_id
    where t.import_id = job.id and t.state = 'pending'
    order by t.position
    limit 200
  loop
    select max(li.added_at) filter (where l.kind = 'wishlist'),
           max(li.note) filter (where l.kind = 'wishlist'),
           coalesce(bool_or(case when job.target = 'collection' then l.kind = 'collection' else true end), false)
      into was_wished_at, was_note, owned
      from list_items li join lists l on l.id = li.list_id
     where l.owner_id = me and li.release_id = it.release_id;

    verdict := 'already';
    if not owned then
      insert into list_items (list_id, release_id, position, import_id)
      values (rack, it.release_id, next_position, job.id)
      on conflict do nothing;
      if found then
        verdict := 'added';
        next_position := next_position + 1;
      end if;
    end if;
    update import_items
       set state = verdict, release_id = it.release_id,
           wished_at = case when verdict = 'added' then was_wished_at end,
           wish_note = case when verdict = 'added' then was_note end
     where import_id = job.id and discogs_id = it.discogs_id;
  end loop;

  -- tres intentos y ninguno ha servido
  update import_items t set state = 'failed'
   where t.import_id = job.id and t.state = 'pending' and t.attempts >= 3
     and t.claimed_at < now() - interval '1 minute'
     and not exists (select 1 from releases r where r.discogs_id = t.discogs_id);

  if not exists (select 1 from import_items where import_id = job.id and state = 'pending') then
    update imports set state = 'done', finished_at = now() where id = job.id;
  end if;
  return import_status(job.id);
end;
$$;

-- Los siguientes que hay que ir a buscar. Apuntados, para que dos pestañas no
-- pidan lo mismo; si nadie vuelve con ellos, al minuto se pueden pedir otra vez.
create function public.claim_import_items(target uuid, most int)
returns setof bigint
language sql
security definer
set search_path = public
as $$
  update import_items t
     set claimed_at = now(), attempts = t.attempts + 1
   where t.import_id = $1
     and t.discogs_id in (
       select p.discogs_id
       from import_items p
       join imports i on i.id = p.import_id
       where p.import_id = $1 and i.user_id = auth.uid() and i.state = 'running'
         and p.state = 'pending' and p.attempts < 3
         and (p.claimed_at is null or p.claimed_at < now() - interval '1 minute')
         and not exists (select 1 from releases r where r.discogs_id = p.discogs_id)
       order by p.attempts, p.position
       limit least(greatest(most, 0), 10)
       for update of p skip locked)
  returning t.discogs_id;
$$;

-- El catálogo pide esperar: se devuelven sin gastar el intento.
create function public.unclaim_import_items(target uuid, ids bigint[])
returns void
language sql
security definer
set search_path = public
as $$
  update import_items t set claimed_at = null, attempts = greatest(t.attempts - 1, 0)
   where t.import_id = $1 and t.state = 'pending' and t.discogs_id = any($2)
     and exists (select 1 from imports i where i.id = $1 and i.user_id = auth.uid());
$$;

-- ----------------------------------------------- parar, mirar y deshacer --
create function public.stop_import(target uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  update imports set state = 'done', finished_at = now()
   where id = stop_import.target and user_id = auth.uid() and state = 'running';
  return import_status(stop_import.target);
end;
$$;

create function public.last_import()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select import_status(i.id) from imports i
  where i.user_id = auth.uid() order by i.created_at desc limit 1;
$$;

create function public.undo_import(target uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  job imports%rowtype;
  gone uuid[];
  stays int;
  wishes uuid;
begin
  select * into job from imports where id = undo_import.target and user_id = me for update;
  if job.id is null or job.state = 'undone' then
    raise exception 'Esa importación no está.' using errcode = 'RK012';
  end if;

  perform lock_library(me);
  with taken as (
    delete from list_items li
     where li.import_id = job.id
       and not exists (select 1 from list_items x join lists l on l.id = x.list_id
                        where x.release_id = li.release_id and l.owner_id = me and l.kind = 'custom')
       and not exists (select 1 from profile_picks k where k.user_id = me and k.release_id = li.release_id)
       and not exists (select 1 from copies c where c.user_id = me and c.release_id = li.release_id)
    returning li.release_id
  )
  select coalesce(array_agg(release_id), '{}') into gone from taken;
  select count(*) into stays from list_items where import_id = job.id;

  select id into wishes from lists where owner_id = me and kind = 'wishlist';
  insert into list_items (list_id, release_id, note, added_at, position)
    select wishes, t.release_id, coalesce(t.wish_note, ''), t.wished_at,
           (select coalesce(max(position) + 1, 0) from list_items where list_id = wishes)
             + row_number() over (order by t.position)::int - 1
    from import_items t
    where t.import_id = job.id and t.wished_at is not null and t.release_id = any(gone)
  on conflict do nothing;

  -- Deseos se queda en privado aunque antes no lo fuera: desde entonces puede
  -- haber algo que se apuntó contando con eso. Volver a enseñarlo es cosa suya.
  update imports set state = 'undone', finished_at = now() where id = job.id;
  return jsonb_build_object('removed', cardinality(gone), 'kept', stays);
end;
$$;

-- -------------------------------------------------------------- actividad --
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

-- ------------------------------------------------------- quién puede qué ---
revoke execute on function
  public.import_status(uuid), public.clean_import_ids(bigint[]), public.lock_library(uuid)
  from public, anon, authenticated;
revoke execute on function
  public.preview_import(text, bigint[]), public.start_import(text, bigint[]),
  public.advance_import(uuid), public.claim_import_items(uuid, int),
  public.unclaim_import_items(uuid, bigint[]),
  public.stop_import(uuid), public.last_import(), public.undo_import(uuid)
  from public, anon;
grant execute on function
  public.preview_import(text, bigint[]), public.start_import(text, bigint[]),
  public.advance_import(uuid), public.claim_import_items(uuid, int),
  public.unclaim_import_items(uuid, bigint[]),
  public.stop_import(uuid), public.last_import(), public.undo_import(uuid)
  to authenticated;

notify pgrst, 'reload schema';

commit;
