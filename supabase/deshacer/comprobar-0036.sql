-- Comprobación de solo lectura para 0036. Antes: false, true, true. Después: true, true, true.
select 'puesta' as que, coalesce((
  select prosrc like '%discogs_id%' and prosrc like '%''mine''%'
  from pg_proc where oid = to_regprocedure('public.wishlist_by_code(text)')
), false)::text as valor
union all
select 'con el enlace se abre', coalesce(has_function_privilege('anon', to_regprocedure('public.wishlist_by_code(text)'), 'execute'), false)::text
union all
-- lo que añade ya se leía sin cuenta: discos y perfiles
select 'no enseña nada nuevo', (
  has_table_privilege('anon', 'public.releases', 'select')
  and has_table_privilege('anon', 'public.profiles', 'select')
  and (select count(*) = 2 from pg_policies
       where schemaname = 'public' and tablename in ('releases', 'profiles') and cmd = 'SELECT' and qual = 'true')
)::text;
