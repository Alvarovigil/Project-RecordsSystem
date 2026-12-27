-- Comprobación de solo lectura para 0034. Antes: false, false, false. Después: true, true, true.
select 'puesta' as que, exists (select 1 from pg_trigger where tgname = 'notifications_push')::text as valor
union all
select 'puede llamar fuera', exists (select 1 from pg_extension where extname = 'pg_net')::text
union all
select 'cerrada a la app', coalesce((
  select bool_and(not has_table_privilege(r, t, 'select') and not has_table_privilege(r, t, 'insert'))
  from unnest(array['anon', 'authenticated']) r,
       (select to_regclass('public.push_subscriptions') t union all select to_regclass('public.push_keys')) tables
), false)::text;
