-- Comprobación de solo lectura para 0039. Antes: todo false. Después: todo true.
with t as (select to_regclass('public.support_tickets') as id,
                  to_regprocedure('public.file_support_ticket(uuid,text,text,jsonb)') as f)
select 'puesta' as que, (id is not null and f is not null)::text as valor from t
union all
select 'cerrada a la app', coalesce(
  (select relrowsecurity from pg_class where oid = id)
  and not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'support_tickets')
  and not has_table_privilege('anon', id, 'select, insert, update, delete')
  and not has_table_privilege('authenticated', id, 'select, insert, update, delete')
  and not has_function_privilege('anon', f, 'execute')
  and not has_function_privilege('authenticated', f, 'execute'), false)::text from t
union all
select 'abierta al servidor', coalesce(
  has_table_privilege('service_role', id, 'insert') and has_function_privilege('service_role', f, 'execute'), false)::text from t
union all
select 'se va con la cuenta', exists (
  select 1 from pg_constraint where conrelid = id and contype = 'f' and confdeltype = 'c')::text from t;
