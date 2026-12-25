-- ============================================================================
-- Comprobación de solo lectura para 0027–0030. Se pasa antes y después.
--
-- «datos» tiene que salir IGUAL las dos veces (salvo lo que la gente haya hecho
-- entre medias). «puesta» dice qué migraciones están: false antes, true después.
-- ============================================================================
with datos as (
  select 1 as n, 'perfiles' as que, count(*)::text as valor, md5(coalesce(string_agg(p::text, '|' order by p.id), '')) as huella from public.profiles p
  union all select 2, 'racks', count(*)::text, md5(coalesce(string_agg(l::text, '|' order by l.id), '')) from public.lists l
  union all select 3, 'discos en racks', count(*)::text, md5(coalesce(string_agg(concat_ws(',', i.list_id, i.release_id, i.position, i.note, i.added_at, i.added_by), '|' order by i.list_id, i.release_id), '')) from public.list_items i
  union all select 4, 'seguimientos', count(*)::text, md5(coalesce(string_agg(f::text, '|' order by f.follower_id, f.following_id), '')) from public.follows f
  union all select 5, 'guardados', count(*)::text, md5(coalesce(string_agg(g::text, '|' order by g.list_id, g.user_id), '')) from public.list_follows g
  union all select 6, 'colaboraciones', count(*)::text, md5(coalesce(string_agg(c::text, '|' order by c.list_id, c.user_id), '')) from public.list_collaborators c
  union all select 7, 'avisos', count(*)::text, md5(coalesce(string_agg(concat_ws(',', a.id, a.user_id, a.actor_id, a.kind, a.list_id, a.release_id, a.actionable, a.read_at, a.created_at), '|' order by a.id), '')) from public.notifications a
), puesta as (
  select 27 as n, '0027 puesta' as que, (to_regprocedure('public.block_user(uuid)') is not null
    and to_regprocedure('public.report(text,uuid,text,text)') is not null
    and (select count(*) from pg_trigger where tgname in ('follows_refuse_blocked', 'list_follows_refuse_blocked', 'list_likes_refuse_blocked', 'list_collaborators_refuse_blocked', 'notifications_mute_blocked')) = 5)::text as valor
  union all select 28, '0028 puesta', (to_regprocedure('public.recommend(uuid,text,uuid,text)') is not null)::text
  union all select 29, '0029 puesta', (to_regprocedure('public.start_import(text,bigint[])') is not null)::text
  union all select 30, '0030 puesta', (select prosrc like '%coleccionista%' from pg_proc where oid = 'public.handle_new_user'::regproc)::text
  union all select 40, 'nadie lee las denuncias desde la app', (to_regclass('public.reports') is null
    or not has_table_privilege('authenticated', to_regclass('public.reports'), 'select'))::text
)
select n, que, valor, huella from datos
union all select n, que, valor, null from puesta
order by n;
