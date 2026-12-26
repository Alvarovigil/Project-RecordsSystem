-- Deshacer 0032: se vuelve a contar por consultas. Las largas cuentan como dos.
-- Con lo nuevo publicado, reconocer pasa a salir como no disponible.
begin;
set local lock_timeout = '3s';
lock table public.recognitions_by_day, public.recognitions_by_person;
create or replace function public.recognition_allowance(who uuid, per_day int, per_month int, spend boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  today date := (now() at time zone 'utc')::date;
begin
  -- de una en una: dos a la vez no pueden gastar la última
  if spend then perform pg_advisory_xact_lock(hashtext('recognitions')); end if;

  if coalesce((select sum(n) from recognitions_by_day where day > today - 31), 0) >= per_month then
    return 'month';
  end if;
  if exists (select 1 from recognitions_by_person where user_id = who and day = today and n >= per_day) then
    return 'day';
  end if;

  if spend then
    delete from recognitions_by_day where day <= today - 31;
    insert into recognitions_by_day as d (day, n) values (today, 1)
    on conflict (day) do update set n = d.n + 1;
    insert into recognitions_by_person as p (user_id, day, n) values (who, today, 1)
    on conflict (user_id) do update
      set n = case when p.day = today then p.n + 1 else 1 end, day = today;
  end if;
  return 'ok';
end;
$$;
drop function if exists public.recognition_seconds(uuid, int, int, int, boolean);
update public.recognitions_by_day set n = ceil(n / 15.0);
update public.recognitions_by_person set n = ceil(n / 15.0);
comment on column public.recognitions_by_day.n is null;
comment on column public.recognitions_by_person.n is null;
commit;
