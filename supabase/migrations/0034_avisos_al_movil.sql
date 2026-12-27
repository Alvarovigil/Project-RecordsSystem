-- ============================================================================
-- Avisos en el móvil: el globo en el icono y la notificación.
--
-- Al entrar un aviso en `notifications`, la base de datos llama a Rackr con su
-- id y Rackr lo manda a los aparatos de esa persona. La llamada no lleva
-- secreto: con el id solo se puede hacer que salga, una vez, un aviso que ya
-- tenía que salir.
--
-- También, qué tipos de notificación quiere cada persona.
--
-- Va antes o después de publicar: sin ella, Rackr no ofrece activar los avisos.
-- Se deshace con supabase/deshacer/0034.sql.
-- ============================================================================

begin;
set local lock_timeout = '3s';
create extension if not exists pg_net;

-- Un aparato, una fila. Solo la toca el servidor: la dirección es la llave
-- para escribirle a ese teléfono.
create table public.push_subscriptions (
  endpoint   text primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant all on public.push_subscriptions to service_role;

-- La firma con la que Rackr se identifica ante Apple y Google. La crea el
-- servidor la primera vez. Si se borra, todos tienen que volver a activarlos.
create table public.push_keys (
  only_one    boolean primary key default true check (only_one),
  public_key  text not null,
  private_key text not null
);
alter table public.push_keys enable row level security;
revoke all on public.push_keys from anon, authenticated;
grant all on public.push_keys to service_role;

-- Lo que cada persona ha apagado. Apagado es que no entra: ni en la campana, ni
-- en el número, ni en el móvil. Las invitaciones no se apagan, que son preguntas.
create table public.notification_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  muted   text[] not null default '{}'
    check (muted <@ array['follow', 'added-to-list', 'saved-list', 'liked-list', 'recommendation'])
);
alter table public.notification_settings enable row level security;
create policy "tus notificaciones las eliges tú"
  on public.notification_settings for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.notification_settings from anon, authenticated;
grant select, insert, update on public.notification_settings to authenticated;
grant all on public.notification_settings to service_role;

create function public.skip_muted_kind()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from notification_settings s
             where s.user_id = new.user_id and new.kind::text = any (s.muted)) then
    return null;
  end if;
  return new;
end;
$$;
revoke all on function public.skip_muted_kind() from public, anon, authenticated;
create trigger notifications_skip_muted
  before insert on public.notifications
  for each row execute function public.skip_muted_kind();

alter table public.notifications add column pushed_at timestamptz;

create function public.push_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from push_subscriptions where user_id = new.user_id) then
    return null;
  end if;
  -- Veinte discos seguidos en un rack, o seguir y dejar de seguir, suenan una
  -- vez. Las recomendaciones ya tienen su tope.
  if new.kind::text <> 'recommendation' and exists (
    select 1 from notifications n
    where n.user_id = new.user_id
      and n.actor_id is not distinct from new.actor_id
      and n.kind = new.kind
      and n.list_id is not distinct from new.list_id
      and n.created_at > new.created_at - interval '10 minutes'
      and (n.created_at, n.id) < (new.created_at, new.id)
  ) then
    return null;
  end if;
  perform net.http_post(
    url := 'https://rackr.club/api/avisos/enviar',
    body := jsonb_build_object('id', new.id)
  );
  return null;
exception when others then
  -- seguir a alguien no puede fallar porque no salga su aviso
  raise warning 'aviso sin enviar: %', sqlerrm;
  return null;
end;
$$;
revoke all on function public.push_notification() from public, anon, authenticated;

create trigger notifications_push
  after insert on public.notifications
  for each row execute function public.push_notification();

commit;
