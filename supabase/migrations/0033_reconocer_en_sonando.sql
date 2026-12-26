-- ============================================================================
-- Reconocer la canción que suena, también desde «Sonando»: su propio tope.
--
-- «Sonando» pregunta solo mientras está abierto, así que podría dejar sin cupo
-- al buscador. Lo suyo se apunta en el total del mes y, aparte, en su cuenta:
-- por persona y día, y entre todos en 31 días. El día de una persona en el
-- buscador no cambia aunque use «Sonando».
--
-- Las cantidades son las de 0032: quince por consulta.
--
-- Necesita 0032. Puede ir antes o después de publicar: sin ella, «Sonando» no
-- pregunta fuera y el buscador sigue igual. Se deshace con
-- supabase/deshacer/0033.sql.
-- ============================================================================

begin;
-- si hay algo largo en marcha, falla y se repite: no se hace esperar a la gente
set local lock_timeout = '3s';

alter table public.recognitions_by_day add column sonando int not null default 0;
alter table public.recognitions_by_person
  add column sonando int not null default 0,
  add column sonando_day date;
comment on column public.recognitions_by_day.sonando is 'de n, lo gastado desde «Sonando»';
comment on column public.recognitions_by_person.sonando is 'lo gastado desde «Sonando» en sonando_day; no está en n';

-- Como recognition_seconds, para «Sonando». per_month es el de todo junto, y
-- sonando_month la parte que puede gastar «Sonando».
create function public.recognition_sonando(who uuid, seconds int, per_day int, sonando_month int, per_month int, spend boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  today date := (now() at time zone 'utc')::date;
  total bigint;
  its bigint;
begin
  if seconds is null or seconds <= 0 then raise exception 'faltan los segundos'; end if;
  -- la misma cerradura que recognition_seconds: el total es de los dos
  if spend then perform pg_advisory_xact_lock(hashtext('recognitions')); end if;

  select coalesce(sum(n), 0), coalesce(sum(sonando), 0) into total, its
  from recognitions_by_day where day > today - 31;
  if total + seconds > per_month or its + seconds > sonando_month then return 'month'; end if;
  if coalesce((select sonando from recognitions_by_person where user_id = who and sonando_day = today), 0) + seconds > per_day then
    return 'day';
  end if;

  if spend then
    delete from recognitions_by_day where day <= today - 31;
    insert into recognitions_by_day as d (day, n, sonando) values (today, seconds, seconds)
    on conflict (day) do update set n = d.n + excluded.n, sonando = d.sonando + excluded.sonando;
    insert into recognitions_by_person as p (user_id, day, n, sonando_day, sonando) values (who, today, 0, today, seconds)
    on conflict (user_id) do update
      set sonando = case when p.sonando_day = today then p.sonando + excluded.sonando else excluded.sonando end,
          sonando_day = today;
  end if;
  return 'ok';
end;
$$;
revoke all on function public.recognition_sonando(uuid, int, int, int, int, boolean) from public, anon, authenticated;
grant execute on function public.recognition_sonando(uuid, int, int, int, int, boolean) to service_role;

commit;
