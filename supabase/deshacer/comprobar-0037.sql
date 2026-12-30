-- Comprobación de solo lectura para 0037.
-- Antes: false, false, false. Después: true, true, true.
-- Las dos últimas son cuentas, iguales antes y después salvo la de invitaciones,
-- que pasa a 0: quién editaba ya la colección (no un rack) de otra persona.
select 'puesta' as que, (to_regclass('public.collection_members') is not null)::text as valor
union all
select 'nadie la lee por fuera', coalesce((
  select bool_and(not has_table_privilege(r, c.oid, 'select, insert, update, delete') and c.relrowsecurity)
  from (values ('anon'), ('authenticated')) as x(r),
       pg_class c
  where c.oid in (to_regclass('public.collection_groups'), to_regclass('public.collection_members'),
                  to_regclass('public.collection_invites'), to_regclass('public.collection_removals'))
), false)::text
union all
select 'a un rack no se invita',
  (not has_any_column_privilege('authenticated', 'public.list_collaborators', 'insert'))::text
union all
select 'colecciones que ya editaba otra persona', count(*)::text
from public.list_collaborators c join public.lists l on l.id = c.list_id
where l.kind = 'collection' and c.status = 'accepted'
union all
select 'invitaciones antiguas a una colección', count(*)::text
from public.list_collaborators c join public.lists l on l.id = c.list_id
where l.kind = 'collection' and c.status = 'pending';
