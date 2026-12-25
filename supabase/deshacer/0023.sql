-- Deshace 0023_set_my_picks.sql. La app vuelve a guardarlos en dos pasos.
begin;
drop function if exists public.set_my_picks(uuid[]);
notify pgrst, 'reload schema';
commit;
