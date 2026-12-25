-- Deshace 0024_catalogo_del_servidor.sql: quien tiene sesión vuelve a añadir discos.
begin;
grant insert, update, delete, truncate on public.releases to anon, authenticated;
drop policy if exists "con sesión puedes añadir discos al catálogo" on public.releases;
create policy "con sesión puedes añadir discos al catálogo"
  on public.releases for insert to authenticated
  with check (created_by = auth.uid());
commit;
