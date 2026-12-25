-- ============================================================================
-- Recomendar un disco o un rack a alguien.
--
-- Es un gesto entre personas y no un canal: a quien te sigue y lo admite, una
-- vez por persona y cosa, veinte al día, con una nota corta y sin respuesta.
-- Todo eso lo comprueba recommend(); la tabla no se escribe de otra manera.
--
-- Seguir a la cuenta oficial no cuenta como permiso: a esa la sigue todo el
-- mundo desde el primer día sin haberlo elegido (0008).
--
-- Quien recomienda no se entera de más de la cuenta: ni de si el otro ya tiene
-- el disco, ni de si la ha quitado, ni de por qué no puede.
--
-- Necesita 0027. No cambia datos. Se deshace con supabase/deshacer/0028.sql
-- (menos el valor nuevo del enum, que Postgres no deja quitar y no molesta).
-- ============================================================================

begin;
-- si hay algo largo en marcha, falla y se repite: no se hace esperar a la gente
set local lock_timeout = '3s';

alter type notification_kind add value if not exists 'recommendation';

create table public.recommendation_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  accepts boolean not null default true
);
comment on table public.recommendation_settings is
  'Si admites recomendaciones. Sin fila, sí. Solo lo ve cada uno.';
alter table public.recommendation_settings enable row level security;
create policy "tu ajuste de recomendaciones es tuyo"
  on public.recommendation_settings for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.recommendation_settings from anon, authenticated;
grant select, insert, update on public.recommendation_settings to authenticated;
grant all on public.recommendation_settings to service_role;

create table public.recommendations (
  id           uuid primary key default gen_random_uuid(),
  sender_id    uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  release_id   uuid references public.releases(id) on delete cascade,
  list_id      uuid references public.lists(id) on delete cascade,
  note         text not null default '' check (char_length(note) <= 200),
  created_at   timestamptz not null default now(),
  dismissed_at timestamptz,
  check (sender_id <> recipient_id),
  check (num_nonnulls(release_id, list_id) = 1)
);
create unique index recommendations_release_once
  on public.recommendations (sender_id, recipient_id, release_id) where release_id is not null;
create unique index recommendations_list_once
  on public.recommendations (sender_id, recipient_id, list_id) where list_id is not null;
create index recommendations_inbox_idx on public.recommendations (recipient_id, created_at desc);
create index recommendations_release_idx on public.recommendations (release_id) where release_id is not null;
create index recommendations_list_idx on public.recommendations (list_id) where list_id is not null;

alter table public.recommendations enable row level security;
create policy "lo que te recomiendan lo ves tú"
  on public.recommendations for select
  using (recipient_id = auth.uid()
         and dismissed_at is null
         and not exists (select 1 from public.blocks b
                         where b.blocker_id = auth.uid() and b.blocked_id = sender_id));
revoke all on public.recommendations from anon, authenticated;
grant select on public.recommendations to authenticated;
grant all on public.recommendations to service_role;

alter table public.notifications
  add column recommendation_id uuid references public.recommendations(id) on delete cascade;
create index notifications_recommendation_idx
  on public.notifications (recommendation_id) where recommendation_id is not null;

-- ------------------------------------------------- a quién se le puede -----
create function public.can_recommend_to(sender uuid, recipient uuid)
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

-- Un rack público, o uno tuyo con enlace.
create function public.can_recommend_list(sender uuid, rack uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from lists
    where id = rack
      and (visibility = 'public' or (visibility = 'unlisted' and owner_id = sender))
  );
$$;

-- ok · already · limit · unavailable · not_found
create function public.recommend(recipient uuid, release_slug text, rack uuid, note text default '')
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  disc uuid;
  made uuid;
begin
  if me is null then
    raise exception 'Hace falta una cuenta.' using errcode = '42501';
  end if;
  if recommend.recipient is null then
    return 'unavailable';
  end if;

  if recommend.rack is not null then
    if not can_recommend_list(me, recommend.rack) then
      return 'not_found';
    end if;
  else
    select r.id into disc from releases r where r.slug = recommend.release_slug;
    if disc is null then
      return 'not_found';
    end if;
  end if;

  -- en fila con un bloqueo que esté entrando a la vez
  perform lock_pair(me, recommend.recipient);
  if not can_recommend_to(me, recommend.recipient) then
    return 'unavailable';
  end if;
  if exists (select 1 from recommendations r
              where r.sender_id = me and r.recipient_id = recommend.recipient
                and (r.release_id = disc or r.list_id = recommend.rack)) then
    return 'already';
  end if;
  if not spend_daily(me, 'recommend', 20) then
    return 'limit';
  end if;

  insert into recommendations (sender_id, recipient_id, release_id, list_id, note)
  values (me, recommend.recipient, disc, recommend.rack, btrim(coalesce(recommend.note, ''), E' \n\r\t'))
  returning id into made;
  insert into notifications (user_id, actor_id, kind, release_id, list_id, recommendation_id)
  values (recommend.recipient, me, 'recommendation', disc, recommend.rack, made);
  return 'ok';
end;
$$;

create function public.recommendation_targets(release_slug text, rack uuid, query text default '')
returns table (id uuid, username citext, display_name text, avatar_url text, already boolean)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.username, p.display_name, p.avatar_url,
         exists (
           select 1 from recommendations r
           left join releases d on d.id = r.release_id
           where r.sender_id = auth.uid() and r.recipient_id = p.id
             and (r.list_id = $2 or d.slug = $1)
         )
  from follows f
  join profiles p on p.id = f.follower_id
  where f.following_id = auth.uid()
    and can_recommend_to(auth.uid(), p.id)
    and (coalesce(btrim($3), '') = ''
         or position(lower(ltrim(btrim($3), '@')) in lower(p.username::text)) > 0
         or position(lower(btrim($3)) in lower(p.display_name)) > 0)
  order by f.created_at desc
  limit 60;
$$;

create function public.dismiss_recommendation(target uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update recommendations set dismissed_at = now()
   where id = target and recipient_id = auth.uid() and dismissed_at is null;
  delete from notifications where recommendation_id = target and user_id = auth.uid();
end;
$$;

-- Un rack con enlace que te recomiendan es un enlace que te mandan: lo ves
-- mientras siga siendo «con enlace», como los que guardas.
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
      and (l.visibility = 'public'
           or l.owner_id = auth.uid()
           -- guardado mientras era con enlace: si pasa a privado, se deja de ver
           or (l.visibility = 'unlisted' and exists (
                 select 1 from public.list_follows f
                 where f.list_id = l.id and f.user_id = auth.uid()))
           or (l.visibility = 'unlisted' and exists (
                 select 1 from public.recommendations r
                 where r.list_id = l.id and r.recipient_id = auth.uid()
                   and r.sender_id = l.owner_id
                   and r.dismissed_at is null
                   and not public.blocked_between(r.sender_id, r.recipient_id))))
  ) or exists (
    select 1 from public.list_collaborators c
    where c.list_id = target
      and c.user_id = auth.uid()
      and c.status = 'accepted'
  );
$$;

-- Lo que alguien te escribe al recomendar también se puede denunciar.
create or replace function public.report(kind text, target uuid, reason text, detail text default '')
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
  elsif report.kind = 'recommendation' then
    select r.sender_id, concat_ws(' · ', nullif(r.note, ''), d.title, l.title)
      into owner, snapshot
      from recommendations r
      left join releases d on d.id = r.release_id
      left join lists l on l.id = r.list_id
     where r.id = report.target and r.recipient_id = me;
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

revoke execute on function
  public.can_recommend_to(uuid, uuid),
  public.can_recommend_list(uuid, uuid)
  from public, anon, authenticated;
revoke execute on function
  public.recommend(uuid, text, uuid, text),
  public.recommendation_targets(text, uuid, text),
  public.dismiss_recommendation(uuid)
  from public, anon;
grant execute on function
  public.recommend(uuid, text, uuid, text),
  public.recommendation_targets(text, uuid, text),
  public.dismiss_recommendation(uuid)
  to authenticated;

notify pgrst, 'reload schema';

commit;
