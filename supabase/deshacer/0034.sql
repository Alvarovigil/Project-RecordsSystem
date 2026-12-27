-- Deshacer 0034. Los avisos siguen en Actividad; dejan de llegar al móvil, y
-- quien los tuviera activados tendrá que volver a activarlos. Se pierde qué tipos había
-- apagado cada persona.
begin;
set local lock_timeout = '3s';
drop trigger if exists notifications_push on public.notifications;
drop function if exists public.push_notification();
drop trigger if exists notifications_skip_muted on public.notifications;
drop function if exists public.skip_muted_kind();
drop table if exists public.notification_settings;
alter table public.notifications drop column if exists pushed_at;
drop table if exists public.push_subscriptions;
drop table if exists public.push_keys;
commit;
