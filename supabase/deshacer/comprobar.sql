-- ============================================================================
-- Comprobación de solo lectura para 0023–0026. Se pasa antes y después.
--
-- «datos» tiene que salir IGUAL las dos veces (salvo lo que la gente haya hecho
-- entre medias). «puesta» dice qué migraciones están: false antes, true después.
-- ============================================================================
with datos as (
  select 1 as n, 'discos del catálogo' as que, count(*)::text as valor, md5(coalesce(string_agg(r::text, '|' order by r.id), '')) as huella from public.releases r
  union all select 2, 'racks', count(*)::text, md5(coalesce(string_agg(concat_ws(',', l.id, l.owner_id, l.title, l.slug, l.visibility), '|' order by l.id), '')) from public.lists l
  union all select 3, 'discos en racks', count(*)::text, md5(coalesce(string_agg(i::text, '|' order by i.list_id, i.release_id), '')) from public.list_items i
  union all select 4, 'colaboraciones', count(*)::text, md5(coalesce(string_agg(c::text, '|' order by c.list_id, c.user_id), '')) from public.list_collaborators c
  union all select 5, 'guardados', count(*)::text, md5(coalesce(string_agg(f::text, '|' order by f.list_id, f.user_id), '')) from public.list_follows f
  union all select 6, 'me gusta', count(*)::text, md5(coalesce(string_agg(k::text, '|' order by k.list_id, k.user_id), '')) from public.list_likes k
  union all select 7, 'tus tres', count(*)::text, md5(coalesce(string_agg(p::text, '|' order by p.user_id, p.position), '')) from public.profile_picks p
), puesta as (
  select 23 as n, '0023 puesta' as que, (to_regprocedure('public.set_my_picks(uuid[])') is not null)::text as valor
  union all select 24, '0024 puesta', (not has_table_privilege('authenticated', 'public.releases', 'insert')
    and not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'releases' and cmd = 'INSERT'))::text
  union all select 25, '0025 puesta', (exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'lists' and policyname = 'racks que puedes leer')
    and to_regprocedure('public.is_invited_to(uuid)') is not null
    and exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'list_collaborators' and policyname = 'tu invitación y las del rack que lees'))::text
  union all select 26, '0026 puesta', (to_regprocedure('public.rack_by_link(citext,text)') is not null)::text
  union all select 30, 'el catálogo se puede leer', has_table_privilege('anon', 'public.releases', 'select')::text
  union all select 31, 'el servidor puede escribir el catálogo', has_table_privilege('service_role', 'public.releases', 'insert')::text
)
select n, que, valor, huella from datos
union all select n, que, valor, null from puesta
order by n;
