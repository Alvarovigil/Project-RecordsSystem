-- Deshacer 0030: vuelve la función de 0002, tal cual. No toca ninguna cuenta.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_username text;
  final_username text;
  suffix int := 0;
begin
  base_username := regexp_replace(
    lower(coalesce(new.raw_user_meta_data->>'user_name',
                   split_part(new.email, '@', 1),
                   'usuario')),
    '[^a-z0-9_]', '', 'g'
  );
  if length(base_username) < 3 then
    base_username := 'usuario';
  end if;
  base_username := left(base_username, 20);

  final_username := base_username;
  while exists (select 1 from public.profiles where username = final_username) loop
    suffix := suffix + 1;
    final_username := left(base_username, 20) || suffix::text;
  end loop;

  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id,
    final_username,
    coalesce(new.raw_user_meta_data->>'full_name', final_username),
    new.raw_user_meta_data->>'avatar_url'
  );

  insert into public.lists (owner_id, title, slug, kind, visibility, position)
  values
    (new.id, 'Mi Colección', 'coleccion', 'collection', 'public', 0),
    (new.id, 'Lista de deseos', 'deseos', 'wishlist', 'private', 1);

  return new;
end;
$$;
