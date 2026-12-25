-- ============================================================================
-- «Solo con el enlace» es solo con el enlace.
--
-- La app promete que un rack así «no sale en tu perfil ni en las búsquedas,
-- pero quien tenga el enlace entra». La base de datos cumple lo mismo.
--
-- Desde aquí:
--   · en las listas solo sale para su dueño, para quien lo edita y para quien
--     se lo ha guardado;
--   · quien trae el enlace entra preguntando por ese rack en concreto
--     (rack_by_link y rack_items_by_link);
--   · guardarlo o darle me gusta sigue pudiéndose, sabiendo cuál es;
--   · quién ha guardado un rack, o le ha dado me gusta, lo ve quien ve el rack.
--
-- Necesita 0025. Los racks públicos y los privados se quedan como estaban.
--
-- ANTES DE APLICARLA: que esté publicado el código que la acompaña. Con el de
-- antes, la dirección de un rack con enlace daría «no encontrado».
--
-- Se puede deshacer volviendo a crear can_read_list, friends_with_release y las
-- políticas de list_follows y list_likes tal como están en 0007, 0004, 0003,
-- 0012 y 0020.
-- ============================================================================

begin;

-- Lo que puedes encontrar: lo público, lo tuyo, lo que editas y lo que guardaste.
create or replace function public.can_read_list(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.lists l
    where l.id = target
      and (l.visibility = 'public'
           or l.owner_id = auth.uid()
           -- guardado mientras era con enlace: si pasa a privado, se deja de ver
           or (l.visibility = 'unlisted' and exists (
                 select 1 from public.list_follows f
                 where f.list_id = l.id and f.user_id = auth.uid())))
  ) or exists (
    select 1 from public.list_collaborators c
    where c.list_id = target
      and c.user_id = auth.uid()
      and c.status = 'accepted'
  );
$$;

-- Lo que puedes abrir si ya sabes cuál es: además, los de «con enlace».
create or replace function public.can_open_list(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_read_list(target) or exists (
    select 1 from public.lists l where l.id = target and l.visibility = 'unlisted'
  );
$$;

-- El enlace: de quién es y cómo se llama en la dirección.
create or replace function public.rack_by_link(handle citext, rack_slug text)
returns setof public.lists
language sql
stable
security definer
set search_path = public
as $$
  select l.*
  from public.lists l
  join public.profiles p on p.id = l.owner_id
  where p.username = handle
    and l.slug = rack_slug
    and public.can_open_list(l.id);
$$;

create or replace function public.rack_items_by_link(handle citext, rack_slug text)
returns setof public.list_items
language sql
stable
security definer
set search_path = public
as $$
  select li.*
  from public.list_items li
  where li.list_id in (select id from public.rack_by_link(handle, rack_slug))
  order by li.position;
$$;

-- Guardar y dar me gusta: basta con saber cuál es.
drop policy if exists "sigues listas que puedes ver" on public.list_follows;
create policy "sigues listas que puedes ver"
  on public.list_follows for insert
  with check (user_id = auth.uid() and public.can_open_list(list_id));

drop policy if exists "das me gusta como tú" on public.list_likes;
create policy "das me gusta como tú"
  on public.list_likes for insert
  with check (user_id = auth.uid() and public.can_open_list(list_id));

-- Y no se descubre un rack mirando quién lo ha guardado.
drop policy if exists "seguidores de listas públicos" on public.list_follows;
create policy "seguidores de listas públicos"
  on public.list_follows for select
  using (user_id = auth.uid() or public.can_read_list(list_id));

drop policy if exists "los me gusta se ven" on public.list_likes;
create policy "los me gusta se ven"
  on public.list_likes for select
  using (user_id = auth.uid() or public.can_read_list(list_id));

-- «Lo tienen tus amigos»: en sus racks públicos.
create or replace function public.friends_with_release(target_release uuid)
returns table (
  user_id     uuid,
  display_name text,
  username    citext,
  avatar_url  text,
  list_id     uuid,
  list_title  text
)
language sql
stable
as $$
  select distinct on (p.id)
         p.id, p.display_name, p.username, p.avatar_url, l.id, l.title
  from public.follows f
  join public.profiles p on p.id = f.following_id
  join public.lists l on l.owner_id = p.id and l.visibility = 'public'
  join public.list_items li on li.list_id = l.id
  where f.follower_id = auth.uid()
    and li.release_id = target_release
  order by p.id, l.item_count desc;
$$;

commit;
