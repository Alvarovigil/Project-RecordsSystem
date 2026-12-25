-- Deshace 0027_bloquear_y_denunciar.sql. Antes, 0029 y 0028.
-- OJO: se pierden los bloqueos y las denuncias que haya.
begin;
drop policy if exists "your inbox is yours" on public.notifications;
create policy "your inbox is yours"
  on public.notifications for select
  using (user_id = auth.uid());
drop trigger if exists notifications_mute_blocked on public.notifications;
drop trigger if exists follows_refuse_blocked on public.follows;
drop trigger if exists list_follows_refuse_blocked on public.list_follows;
drop trigger if exists list_likes_refuse_blocked on public.list_likes;
drop trigger if exists list_collaborators_refuse_blocked on public.list_collaborators;
drop function if exists public.report(text, uuid, text, text);
drop function if exists public.block_user(uuid);
drop function if exists public.refuse_if_blocked();
drop function if exists public.mute_if_blocked();
drop function if exists public.spend_daily(uuid, text, int);
drop function if exists public.lock_pair(uuid, uuid);
drop function if exists public.blocked_between(uuid, uuid);
drop table if exists public.reports;
drop table if exists public.daily_counts;
drop table if exists public.blocks;
notify pgrst, 'reload schema';
commit;
