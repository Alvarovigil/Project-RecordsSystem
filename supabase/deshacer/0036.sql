-- Deshace 0036_deseos_con_ficha.sql: la función, como la dejó 0035. Los enlaces
-- siguen abriendo; se quedan sin sonido, sin ficha y sin «guardar».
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
    'records', coalesce((
      select jsonb_agg(jsonb_build_object(
               'title', r.title,
               'artist', r.artist,
               'year', r.year,
               'label', r.label,
               'country', r.country,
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
