-- Comprobación de solo lectura para 0033.
-- Antes: false, false y N. Después: true, true y N, el mismo (si nadie ha
-- buscado entre medias).
select 'puesta' as que, (to_regprocedure('public.recognition_sonando(uuid,integer,integer,integer,integer,boolean)') is not null)::text as valor
union all
select 'cerrada a la app', coalesce((
  select bool_and(not has_function_privilege(r, f, 'execute'))
  from unnest(array['anon', 'authenticated']) r,
       (select to_regprocedure('public.recognition_sonando(uuid,integer,integer,integer,integer,boolean)') f) fn
), false)::text
union all
select 'cuenta', (select coalesce(sum(n), 0)::text from public.recognitions_by_day);
