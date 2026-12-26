-- Comprobación de solo lectura para 0031. Antes: false, false. Después: true, true.
-- 0031 no toca ninguna tabla que ya exista: no hay datos que comparar.
select 'puesta' as que, (to_regprocedure('public.recognition_allowance(uuid,integer,integer,boolean)') is not null)::text as valor
union all
select 'cerrada a la app', coalesce((
  select bool_and(not has_table_privilege(r, t, 'select') and not has_function_privilege(r, f, 'execute'))
  from unnest(array['anon', 'authenticated']) r,
       (select to_regclass('public.recognitions_by_day') t union all select to_regclass('public.recognitions_by_person')) tables,
       (select to_regprocedure('public.recognition_allowance(uuid,integer,integer,boolean)') f) fn
), false)::text;
