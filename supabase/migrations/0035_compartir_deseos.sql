-- ============================================================================
-- Compartir la lista de deseos con un enlace que se abre sin cuenta.
--
-- La lista no cambia de visibilidad: sigue privada, y no sale en ningún sitio.
-- Compartirla crea un código al azar, y con él wishlist_by_code() enseña lo
-- justo: el nombre y la foto de su dueño, y los discos. Dejar de compartirla
-- borra el código, y con él los avisos que lo llevaban; volver a compartirla
-- hace otro.
--
-- También, mandársela a quien te sigue: le llega un aviso que abre ese enlace.
-- Con las reglas de recomendar (0028): a quien lo admite, veinte al día.
--
-- Necesita 0034. No cambia datos. Va antes o después de publicar: sin ella,
-- Rackr no ofrece compartir. Se deshace con supabase/deshacer/0035.sql (menos
-- el valor nuevo del enum, que Postgres no deja quitar y no molesta).
-- ============================================================================

begin;
-- si hay algo largo en marcha, falla y se repite: no se hace esperar a la gente
set local lock_timeout = '3s';

alter type notification_kind add value if not exists 'shared-wishlist';

create table public.wish_links (
  owner_id   uuid primary key references public.profiles(id) on delete cascade,
  code       text not null unique check (code ~ '^[A-Za-z0-9]{16}$'),
  created_at timestamptz not null default now()
);
comment on table public.wish_links is
  'El enlace de tu lista de deseos. Con fila, está compartida. Solo la ve su dueño.';
alter table public.wish_links enable row level security;
create policy "tu enlace lo ves tú"
  on public.wish_links for select using (owner_id = auth.uid());
create policy "dejas de compartir lo tuyo"
  on public.wish_links for delete using (owner_id = auth.uid());
-- crear y cambiar, nadie a mano: el código lo pone share_wishlist()
revoke all on public.wish_links from anon, authenticated;
grant select, delete on public.wish_links to authenticated;
grant all on public.wish_links to service_role;

-- El aviso lleva el código. Si el enlace deja de valer, el aviso se va con él.
alter table public.notifications
  add column wish_code text references public.wish_links(code) on delete cascade;
create index notifications_wish_code_idx
  on public.notifications (wish_code) where wish_code is not null;

-- y se puede apagar, como los demás
alter table public.notification_settings drop constraint notification_settings_muted_check;
alter table public.notification_settings add constraint notification_settings_muted_check
  check (muted <@ array['follow', 'added-to-list', 'saved-list', 'liked-list', 'recommendation', 'shared-wishlist']);

-- ------------------------------------------------------------ compartir -----
-- El enlace; si ya lo había, el mismo.
create function public.share_wishlist()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  made text;
begin
  if auth.uid() is null then
    raise exception 'Hace falta una cuenta.' using errcode = '42501';
  end if;
  -- noventa bits al azar, en letras y números: con un guion al final, un chat
  -- cortaría el enlace
  insert into wish_links (owner_id, code)
  values (auth.uid(), left(translate(encode(uuid_send(gen_random_uuid()), 'base64'), '+/', 'xY'), 16))
  on conflict (owner_id) do update set owner_id = excluded.owner_id
  returning code into made;
  return made;
end;
$$;

-- ---------------------------------------------------------------- abrir -----
-- Lo que ve cualquiera que traiga el enlace, y nada más: ni ids, ni usuario, ni
-- notas. Null si no existe o ya no se comparte, sin decir cuál de las dos.
create function public.wishlist_by_code(code text)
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

-- ----------------------------------------------- mandársela a alguien ------
-- ok · already · limit · unavailable · not_found
create function public.send_wishlist(recipient uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  link text;
begin
  if me is null then
    raise exception 'Hace falta una cuenta.' using errcode = '42501';
  end if;
  if send_wishlist.recipient is null then
    return 'unavailable';
  end if;
  -- en fila con un bloqueo que esté entrando a la vez, y consigo misma
  perform lock_pair(me, send_wishlist.recipient);
  -- que no se deje de compartir a medias
  select w.code into link from wish_links w where w.owner_id = me for share;
  if link is null then
    return 'not_found';
  end if;
  if not can_recommend_to(me, send_wishlist.recipient) then
    return 'unavailable';
  end if;
  if exists (select 1 from notifications n
             where n.user_id = send_wishlist.recipient and n.wish_code = link) then
    return 'already';
  end if;
  if not spend_daily(me, 'wishlist', 20) then
    return 'limit';
  end if;
  insert into notifications (user_id, actor_id, kind, wish_code)
  values (send_wishlist.recipient, me, 'shared-wishlist', link);
  return 'ok';
end;
$$;

-- a quién: los mismos que para recomendar
create function public.wishlist_targets(query text default '')
returns table (id uuid, username citext, display_name text, avatar_url text, already boolean)
language sql
stable
security definer
set search_path = public
as $$
  select t.id, t.username, t.display_name, t.avatar_url,
         exists (
           select 1 from notifications n
           join wish_links w on w.code = n.wish_code
           where n.user_id = t.id and w.owner_id = auth.uid()
         )
  from recommendation_targets(null, null, $1) t;
$$;

revoke execute on function
  public.share_wishlist(),
  public.send_wishlist(uuid),
  public.wishlist_targets(text),
  public.wishlist_by_code(text)
  from public, anon, authenticated;
grant execute on function
  public.share_wishlist(),
  public.send_wishlist(uuid),
  public.wishlist_targets(text)
  to authenticated;
grant execute on function public.wishlist_by_code(text) to anon, authenticated;

notify pgrst, 'reload schema';

commit;
