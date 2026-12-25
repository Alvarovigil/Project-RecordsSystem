-- ============================================================================
-- Bloquear y denunciar.
--
-- Bloquear es de dos: corta lo que hay entre ellos (seguirse, tener guardados
-- los racks del otro, editarlos) y no deja que vuelva a empezar por ninguno de
-- los dos lados. La regla está aquí y no en la pantalla: la cumplen los
-- triggers, venga la escritura de donde venga.
--
-- Solo quien bloquea sabe que ha bloqueado. Los avisos que ya había de esa
-- persona no se borran: dejan de verse mientras dure el bloqueo.
--
-- Una denuncia la escribe una función y la lee solo la administración. Guarda
-- lo que se veía en ese momento, por si luego se cambia.
--
-- Necesita 0026. No cambia datos. Se deshace con supabase/deshacer/0027.sql.
-- ============================================================================

begin;
-- si hay algo largo en marcha, falla y se repite: no se hace esperar a la gente
set local lock_timeout = '3s';

-- -------------------------------------------------------------- bloqueos ---
create table public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id);

alter table public.blocks enable row level security;
create policy "tus bloqueos solo los ves tú"
  on public.blocks for select using (blocker_id = auth.uid());
create policy "desbloqueas tú"
  on public.blocks for delete using (blocker_id = auth.uid());

revoke all on public.blocks from anon, authenticated;
grant select, delete on public.blocks to authenticated;
-- sin sesión no hay filas que ver, pero la política de los avisos la consulta
grant select on public.blocks to anon;
grant all on public.blocks to service_role;

-- De uso interno: desde fuera diría quién ha bloqueado a quién.
create function public.blocked_between(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

-- Bloquear y seguir a la vez: van en fila, o el seguimiento se colaría entre
-- que se corta y que se apunta el bloqueo.
create function public.lock_pair(a uuid, b uuid)
returns void
language sql
set search_path = public
as $$
  select pg_advisory_xact_lock(hashtextextended(least(a, b)::text || greatest(a, b)::text, 27));
$$;

create function public.block_user(target uuid)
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

-- Seguir, invitar, guardar y dar me gusta: con un bloqueo por medio, no.
create function public.refuse_if_blocked()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  one uuid;
  other uuid;
  -- quien puede escribir esta fila: tú, o el dueño del rack si es una invitación
  author uuid;
begin
  if tg_table_name = 'follows' then
    one := new.follower_id;
    other := new.following_id;
  else
    one := new.user_id;
    select owner_id into other from lists where id = new.list_id;
  end if;
  author := case when tg_table_name = 'list_collaborators' then other else one end;
  -- las filas de otras personas no se miran aquí: las rechazan sus permisos
  if one is null or other is null or one = other
     or (auth.uid() is not null and auth.uid() is distinct from author) then
    return new;
  end if;

  perform lock_pair(one, other);
  if blocked_between(one, other) then
    -- sin decir por qué: eso solo lo sabe quien bloquea
    raise exception 'No se ha podido hacer.' using errcode = 'RK001';
  end if;
  return new;
end;
$$;

create trigger follows_refuse_blocked
  before insert on public.follows
  for each row execute function public.refuse_if_blocked();
create trigger list_follows_refuse_blocked
  before insert on public.list_follows
  for each row execute function public.refuse_if_blocked();
create trigger list_likes_refuse_blocked
  before insert on public.list_likes
  for each row execute function public.refuse_if_blocked();
create trigger list_collaborators_refuse_blocked
  before insert on public.list_collaborators
  for each row execute function public.refuse_if_blocked();

-- Y ningún aviso, tampoco los que llegan por un tercero (dos que editan el
-- rack de otra persona): el hecho ocurre, el aviso no sale.
create function public.mute_if_blocked()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if blocked_between(new.user_id, new.actor_id) then
    return null;
  end if;
  return new;
end;
$$;

create trigger notifications_mute_blocked
  before insert on public.notifications
  for each row execute function public.mute_if_blocked();

drop policy if exists "your inbox is yours" on public.notifications;
create policy "your inbox is yours"
  on public.notifications for select
  using (user_id = auth.uid()
         and not exists (select 1 from public.blocks b
                         where b.blocker_id = auth.uid() and b.blocked_id = actor_id));

-- --------------------------------------------------- cuántas llevas hoy ----
-- Una cuenta aparte y no contar filas: las filas se borran con lo que señalan,
-- y borrar un rack no puede devolverte el cupo.
create table public.daily_counts (
  user_id uuid not null references public.profiles(id) on delete cascade,
  what    text not null,
  day     date not null default current_date,
  n       int not null default 1,
  primary key (user_id, what, day)
);
alter table public.daily_counts enable row level security;
revoke all on public.daily_counts from anon, authenticated;
grant all on public.daily_counts to service_role;

-- Gasta una si queda; dice si quedaba.
create function public.spend_daily(who uuid, thing text, most int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  spent int;
begin
  delete from daily_counts where user_id = who and what = thing and day < current_date;
  insert into daily_counts as c (user_id, what) values (who, thing)
  on conflict (user_id, what, day) do update set n = c.n + 1 where c.n < most
  returning n into spent;
  return spent is not null;
end;
$$;

-- -------------------------------------------------------------- denuncias --
create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  -- quien denuncia puede irse y la denuncia sigue en pie
  reporter_id uuid references public.profiles(id) on delete set null,
  -- de quién es lo denunciado: si se borra su cuenta, no queda nada que mirar
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  target_kind text not null check (target_kind in ('profile', 'list', 'recommendation')),
  target_id   uuid not null,
  reason      text not null check (reason in ('spam', 'abuse', 'sexual', 'impersonation', 'other')),
  detail      text not null default '' check (char_length(detail) <= 500),
  -- lo que se veía al denunciarlo
  seen        text not null default '',
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  unique (reporter_id, target_kind, target_id)
);
create index reports_open_idx on public.reports (created_at desc) where resolved_at is null;

-- Sin políticas: nadie la lee ni la escribe desde la app.
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant all on public.reports to service_role;

-- ok · already · limit · not_found
create function public.report(kind text, target uuid, reason text, detail text default '')
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  owner uuid;
  snapshot text;
begin
  if me is null then
    raise exception 'Hace falta una cuenta.' using errcode = '42501';
  end if;

  if report.kind = 'profile' then
    select p.id, concat_ws(' · ', '@' || p.username, p.display_name, p.bio)
      into owner, snapshot
      from profiles p where p.id = report.target;
  elsif report.kind = 'list' then
    select l.owner_id, concat_ws(' · ', l.title, l.description)
      into owner, snapshot
      from lists l where l.id = report.target and can_open_list(l.id);
  end if;
  if owner is null or owner = me then
    return 'not_found';
  end if;

  if exists (select 1 from reports r
              where r.reporter_id = me and r.target_kind = report.kind and r.target_id = report.target) then
    return 'already';
  end if;
  if not spend_daily(me, 'report', 10) then
    return 'limit';
  end if;
  insert into reports (reporter_id, owner_id, target_kind, target_id, reason, detail, seen)
  values (me, owner, report.kind, report.target, report.reason, coalesce(report.detail, ''), snapshot)
  on conflict do nothing;
  return 'ok';
end;
$$;

-- ------------------------------------------------------- quién puede qué ---
revoke execute on function
  public.blocked_between(uuid, uuid),
  public.lock_pair(uuid, uuid),
  public.spend_daily(uuid, text, int),
  public.refuse_if_blocked(),
  public.mute_if_blocked()
  from public, anon, authenticated;
revoke execute on function public.block_user(uuid), public.report(text, uuid, text, text) from public, anon;
grant execute on function public.block_user(uuid), public.report(text, uuid, text, text) to authenticated;

notify pgrst, 'reload schema';

commit;
