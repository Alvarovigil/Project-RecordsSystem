-- Deshace 0025_racks_compartidos.sql. Si está puesta la 0026, deshaz antes esa.
begin;
drop policy if exists "racks que puedes leer" on public.lists;
drop policy if exists "listas no privadas o propias" on public.lists;
create policy "listas no privadas o propias"
  on public.lists for select
  using (visibility <> 'private' or owner_id = auth.uid());

drop function if exists public.is_invited_to(uuid);

drop policy if exists "tu invitación y las del rack que lees" on public.list_collaborators;
drop policy if exists "collaborators readable with the list" on public.list_collaborators;
create policy "collaborators readable with the list"
  on public.list_collaborators for select
  using (public.can_read_list(list_id));
commit;
