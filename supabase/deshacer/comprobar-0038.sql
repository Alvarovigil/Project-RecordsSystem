-- Comprobación de solo lectura para 0038.
-- «la siguen», «sigue ella» y «la bloquean» pasan a 0; antes dicen a cuántos toca.
-- «le llega sin elegirlo» son las cuentas que la habían dejado: recuperan lo suyo.
with o as (select 'd2b6968d-8742-40bc-9f69-7f43ed8b9d86'::uuid as id)
select 'puesta' as que, (to_regprocedure('public.is_official(uuid)') is not null)::text as valor
union all
select 'ese id es', coalesce((select '@' || username from public.profiles p, o where p.id = o.id), 'nadie: NO aplicar')
union all
select 'la siguen', count(*)::text from public.follows f, o where f.following_id = o.id
union all
select 'le llega sin elegirlo', count(*)::text from public.profiles p, o
 where p.id <> o.id and not exists (select 1 from public.follows f where f.follower_id = p.id and f.following_id = o.id)
union all
select 'sigue ella', count(*)::text from public.follows f, o where f.follower_id = o.id
union all
select 'la bloquean', count(*)::text from public.blocks b, o where b.blocked_id = o.id;
