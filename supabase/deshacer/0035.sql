-- Deshace 0035_compartir_deseos.sql.
-- OJO: los enlaces que haya dejan de abrir para siempre, y se van sus avisos.
-- El valor «shared-wishlist» del enum notification_kind se queda: Postgres no
-- deja quitarlo y nadie lo usa.
begin;
set local lock_timeout = '3s';
drop function if exists public.wishlist_targets(text);
drop function if exists public.send_wishlist(uuid);
drop function if exists public.wishlist_by_code(text);
drop function if exists public.share_wishlist();
delete from public.notifications where kind::text = 'shared-wishlist';
alter table public.notifications drop column if exists wish_code;
drop table if exists public.wish_links;
delete from public.daily_counts where what = 'wishlist';
alter table public.notification_settings drop constraint notification_settings_muted_check;
update public.notification_settings set muted = array_remove(muted, 'shared-wishlist')
 where 'shared-wishlist' = any (muted);
alter table public.notification_settings add constraint notification_settings_muted_check
  check (muted <@ array['follow', 'added-to-list', 'saved-list', 'liked-list', 'recommendation']);
notify pgrst, 'reload schema';
commit;
