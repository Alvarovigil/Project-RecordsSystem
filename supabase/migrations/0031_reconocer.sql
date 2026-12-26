-- ============================================================================
-- Reconocer la canción que suena: cuántas van.
--
-- Es gratis hasta tres horas de sonido al mes, así que se cuentan aquí y no en
-- la memoria del servidor: por persona y día, y entre todos en los últimos 31
-- días. Se cuentan consultas y no segundos porque todas duran lo mismo. Se mira
-- una ventana de 31 días y no el mes del calendario porque su mes puede empezar
-- cualquier día.
--
-- Solo se guardan números: ni qué se escuchó ni el sonido. La cuenta la lleva
-- el servidor (SUPABASE_SERVICE_ROLE_KEY); desde la app no se puede leer ni
-- gastar. Sin esta migración, reconocer sale como no disponible.
--
-- No cambia datos ni depende de 0027–0030. Se deshace con
-- supabase/deshacer/0031.sql.
-- ============================================================================

begin;
-- si hay algo largo en marcha, falla y se repite: no se hace esperar a la gente
set local lock_timeout = '3s';

create table public.recognitions_by_day (
  day date primary key,
  n   int not null default 0
);
create table public.recognitions_by_person (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  day     date not null,
  n       int not null default 0
);
alter table public.recognitions_by_day enable row level security;
alter table public.recognitions_by_person enable row level security;
revoke all on public.recognitions_by_day, public.recognitions_by_person from anon, authenticated;
grant all on public.recognitions_by_day, public.recognitions_by_person to service_role;

-- «ok», «day» (esa persona ya ha llegado hoy) o «month» (hemos llegado todos).
-- Con spend, si es «ok», apunta una.
create function public.recognition_allowance(who uuid, per_day int, per_month int, spend boolean)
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
revoke all on function public.recognition_allowance(uuid, int, int, boolean) from public, anon, authenticated;
grant execute on function public.recognition_allowance(uuid, int, int, boolean) to service_role;

commit;
