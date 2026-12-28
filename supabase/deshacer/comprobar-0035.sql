-- Comprobación de solo lectura para 0035. Antes: false, false, false. Después: true, true, true.
select 'puesta' as que, (to_regclass('public.wish_links') is not null)::text as valor
union all
select 'con el enlace se abre', coalesce(has_function_privilege('anon', to_regprocedure('public.wishlist_by_code(text)'), 'execute'), false)::text
union all
select 'sin él no se ve nada', coalesce((
  select not has_table_privilege('anon', t, 'select')
     and not has_table_privilege('authenticated', t, 'insert')
     and not has_table_privilege('authenticated', t, 'update')
     and (select relrowsecurity from pg_class where oid = t)
  from (select to_regclass('public.wish_links') t) x
), false)::text;
