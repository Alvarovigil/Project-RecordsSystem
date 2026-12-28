-- ============================================================================
-- La lista de deseos compartida, con lo que hace falta para escuchar cada disco,
-- abrir su ficha y guardárselo.
--
-- wishlist_by_code() contesta lo de antes y además:
--  · por disco: slug, discogs_id, genre y preview. Ya los lee cualquiera, sin
--    cuenta, en releases (0003).
--  · username: para llegar a su perfil. Los perfiles los ve todo el mundo, con
--    bloqueo o sin él (0003, 0027): dejarlo en blanco a quien está bloqueado le
--    diría que lo está. Si algún día un perfil se puede cerrar, esta función
--    tiene que mirarlo: se salta los permisos de quien pregunta.
--  · mine: si quien mira es su dueño. Sin sesión, false.
-- Siguen sin salir ids de personas o de listas, notas, fechas ni correo.
--
-- Necesita 0035. No cambia datos ni permisos. Va antes o después de publicar: la
-- web de antes no mira lo nuevo, y la de después se apaña sin ello. Se deshace
-- con supabase/deshacer/0036.sql.
-- ============================================================================

begin;
set local lock_timeout = '3s';

create or replace function public.wishlist_by_code(code text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'name', coalesce(nullif(btrim(p.display_name), ''), '@' || p.username),
    'avatar', p.avatar_url,
    'username', p.username,
    'mine', coalesce(p.id = auth.uid(), false),
    'records', coalesce((
      select jsonb_agg(jsonb_build_object(
               'slug', r.slug,
               'discogs_id', r.discogs_id,
               'title', r.title,
               'artist', r.artist,
               'year', r.year,
               'label', r.label,
               'country', r.country,
               'genre', r.genre,
               'preview', r.preview_url,
               'cover', coalesce(c.cover_url, r.cover_url)
             ) order by li.position, li.release_id)
      from lists l
      join list_items li on li.list_id = l.id
      join releases r on r.id = li.release_id
      left join release_covers c on c.release_id = r.id and c.user_id = l.owner_id
      where l.owner_id = p.id and l.kind = 'wishlist'
    ), '[]'::jsonb)
  )
  from wish_links w
  join profiles p on p.id = w.owner_id
  where w.code = $1;
$$;

notify pgrst, 'reload schema';

commit;
