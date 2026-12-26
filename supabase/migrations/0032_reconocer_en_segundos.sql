-- ============================================================================
-- Reconocer la canción que suena: el tope pasa a contarse en segundos.
--
-- Las tres horas gratis del mes son de sonido, y ahora hay dos escuchas de
-- distinto largo: doce segundos y, si con eso no sale, treinta. Las que ya se
-- han contado pasan a quince segundos cada una, que es lo que se apunta por una
-- de doce.
--
-- recognition_allowance (0031) se queda, contando en segundos por debajo: así
-- lo que está publicado sigue funcionando hasta que se publique lo nuevo.
--
-- Necesita 0031. Va ANTES de publicar: sin ella, reconocer sale como no
-- disponible. Se deshace con supabase/deshacer/0032.sql.
-- ============================================================================

begin;
-- si hay algo largo en marcha, falla y se repite: no se hace esperar a la gente
set local lock_timeout = '3s';
lock table public.recognitions_by_day, public.recognitions_by_person;

update public.recognitions_by_day set n = n * 15;
update public.recognitions_by_person set n = n * 15;
comment on column public.recognitions_by_day.n is 'segundos de sonido enviados';
comment on column public.recognitions_by_person.n is 'segundos de sonido enviados';

-- ¿Caben estos segundos? «ok», «day» (a esa persona no le quedan hoy) o «month»
-- (no quedan entre todos). Con spend, si es «ok», los apunta.
create function public.recognition_seconds(who uuid, seconds int, per_day int, per_month int, spend boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  today date := (now() at time zone 'utc')::date;
begin
  if seconds is null or seconds <= 0 then raise exception 'faltan los segundos'; end if;
  -- de una en una: dos a la vez no pueden gastar lo último
  if spend then perform pg_advisory_xact_lock(hashtext('recognitions')); end if;

  if coalesce((select sum(n) from recognitions_by_day where day > today - 31), 0) + seconds > per_month then
    return 'month';
  end if;
  if coalesce((select n from recognitions_by_person where user_id = who and day = today), 0) + seconds > per_day then
    return 'day';
  end if;

  if spend then
    delete from recognitions_by_day where day <= today - 31;
    insert into recognitions_by_day as d (day, n) values (today, seconds)
    on conflict (day) do update set n = d.n + excluded.n;
    insert into recognitions_by_person as p (user_id, day, n) values (who, today, seconds)
    on conflict (user_id) do update
      set n = case when p.day = today then p.n + excluded.n else excluded.n end, day = today;
  end if;
  return 'ok';
end;
$$;
revoke all on function public.recognition_seconds(uuid, int, int, int, boolean) from public, anon, authenticated;
grant execute on function public.recognition_seconds(uuid, int, int, int, boolean) to service_role;

create or replace function public.recognition_allowance(who uuid, per_day int, per_month int, spend boolean)
returns text
language sql
security definer
set search_path = public
as $$
  select recognition_seconds(who, 15, per_day * 15, per_month * 15, spend);
$$;

commit;
