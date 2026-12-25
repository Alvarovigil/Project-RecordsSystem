-- ============================================================================
-- Tus tres, de una vez.
--
-- Cambiar los tres discos con los que te presentas son dos pasos: quitar los
-- que había y poner los nuevos. Desde la app son dos viajes, y si el segundo no
-- llega te quedas sin ninguno. Aquí van juntos: o los tres nuevos, o los de
-- antes.
--
-- SECURITY INVOKER: mandan las políticas de profile_picks, así que solo toca
-- los tuyos. La app la usa si existe y, si no, lo hace en dos pasos y repone lo
-- anterior cuando el segundo falla (lib/data/supabase.ts).
--
-- Se puede deshacer con: drop function public.set_my_picks(uuid[]);
-- ============================================================================

begin;

create or replace function public.set_my_picks(picked uuid[])
returns void
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sin sesión' using errcode = '42501';
  end if;
  if coalesce(cardinality(picked), 0) > 3 then
    raise exception 'Son tres' using errcode = '22023';
  end if;

  delete from public.profile_picks where user_id = auth.uid();
  insert into public.profile_picks (user_id, release_id, position)
  select auth.uid(), t.release_id, (t.n - 1)::int
  from unnest(picked) with ordinality as t(release_id, n);
end;
$$;

revoke execute on function public.set_my_picks(uuid[]) from public, anon;
grant execute on function public.set_my_picks(uuid[]) to authenticated;

commit;
