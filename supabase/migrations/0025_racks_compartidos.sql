-- ============================================================================
-- Un rack privado compartido lo ve quien lo comparte.
--
-- Al aceptar una invitación podías leer y escribir los discos de un rack
-- privado (can_read_list y can_write_list, 0007), pero no el rack: la política
-- de `lists` seguía siendo la de 0003, de cuando no había editores. Así que no
-- salía en tu estantería ni sabías cómo se llamaba.
--
-- Y aceptar tampoco servía: la invitación solo la veía quien ya podía ver el
-- rack, así que la respuesta no encontraba ninguna fila que cambiar. Tu
-- invitación la ves siempre, que para eso es tuya.
--
-- La regla del rack: lo ves si puedes ver lo que hay dentro, y si te han
-- invitado y aún no has contestado, para saber a qué. can_read_list es SECURITY
-- DEFINER, así que no se llama a sí misma.
--
-- Se deshace con supabase/deshacer/0025.sql.
-- ============================================================================

begin;

-- Quien tiene una invitación sin contestar ve qué rack es (el nombre, no los
-- discos): si no, la app no puede decirle a qué le invitan.
create or replace function public.is_invited_to(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.list_collaborators c
    where c.list_id = target
      and c.user_id = auth.uid()
      and c.status = 'pending'
  );
$$;

drop policy if exists "listas no privadas o propias" on public.lists;
drop policy if exists "racks que puedes leer" on public.lists;
create policy "racks que puedes leer"
  on public.lists for select
  using (visibility = 'public' or owner_id = auth.uid() or public.can_read_list(id)
         or public.is_invited_to(id));

drop policy if exists "collaborators readable with the list" on public.list_collaborators;
drop policy if exists "tu invitación y las del rack que lees" on public.list_collaborators;
create policy "tu invitación y las del rack que lees"
  on public.list_collaborators for select
  using (user_id = auth.uid() or public.can_read_list(list_id));

commit;
