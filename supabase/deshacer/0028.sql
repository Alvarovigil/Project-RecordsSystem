-- Deshace 0028_recomendar.sql. Antes, 0029.
-- OJO: se pierden las recomendaciones que haya. El valor «recommendation» del
-- enum notification_kind se queda: Postgres no deja quitarlo y nadie lo usa.
begin;
delete from public.notifications where recommendation_id is not null;
alter table public.notifications drop column if exists recommendation_id;
delete from public.reports where target_kind = 'recommendation';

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
                 where f.list_id = l.id and f.user_id = auth.uid())))
  ) or exists (
    select 1 from public.list_collaborators c
    where c.list_id = target
      and c.user_id = auth.uid()
      and c.status = 'accepted'
  );
$$;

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

drop function if exists public.dismiss_recommendation(uuid);
drop function if exists public.recommendation_targets(text, uuid, text);
drop function if exists public.recommend(uuid, text, uuid, text);
drop function if exists public.can_recommend_list(uuid, uuid);
drop function if exists public.can_recommend_to(uuid, uuid);
drop table if exists public.recommendations;
drop table if exists public.recommendation_settings;
notify pgrst, 'reload schema';
commit;
