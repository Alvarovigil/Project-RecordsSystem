-- ===========================================================================
-- Con qué nombre de usuario nace una cuenta
--
-- Con el que traiga del servicio con el que entra; si no trae, con uno hecho de
-- su nombre visible, que ya es público; y si tampoco hay, «coleccionista» y un
-- número. En la bienvenida se puede cambiar.
--
-- No toca ninguna cuenta que ya exista.
-- ===========================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  shown text := coalesce(nullif(btrim(new.raw_user_meta_data->>'full_name'), ''),
                         nullif(btrim(new.raw_user_meta_data->>'name'), ''));
  base_username text;
  final_username text;
begin
  -- hay servicios que ponen el correo en el campo del nombre
  if shown like '%@%' then shown := null; end if;

  base_username := coalesce(nullif(new.raw_user_meta_data->>'user_name', ''), shown, '');
  if base_username like '%@%' then base_username := ''; end if;
  base_username := left(regexp_replace(
    translate(lower(base_username), 'áàâäãåéèêëíìîïóòôöõúùûüñç', 'aaaaaaeeeeiiiiooooouuuunc'),
    '[^a-z0-9_]', '', 'g'), 18);

  final_username := base_username;
  if length(base_username) < 3 then
    base_username := 'coleccionista';
    final_username := base_username || (1000 + floor(random() * 9000))::int;
  end if;

  -- al azar y no de uno en uno: dos personas a la vez no chocan
  while exists (select 1 from public.profiles where username = final_username) loop
    final_username := base_username || (1000 + floor(random() * 99000))::int;
  end loop;

  insert into public.profiles (id, username, display_name, avatar_url)
  values (new.id, final_username, coalesce(shown, final_username), new.raw_user_meta_data->>'avatar_url');

  insert into public.lists (owner_id, title, slug, kind, visibility, position)
  values
    (new.id, 'Mi Colección', 'coleccion', 'collection', 'public', 0),
    (new.id, 'Lista de deseos', 'deseos', 'wishlist', 'private', 1);

  return new;
end;
$$;
