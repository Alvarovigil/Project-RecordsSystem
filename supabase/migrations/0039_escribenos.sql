-- ============================================================================
-- «Escríbenos»: problemas, dudas, ideas y lo que sea, desde dentro de Rackr.
--
-- Como las denuncias (0027): nadie la lee ni la escribe desde la app. Entra por
-- /api/support y se lee en el panel, las dos cosas con la clave del servidor.
--
-- Si alguien borra su cuenta, sus mensajes se van con ella: pueden llevar datos
-- suyos, y borrar la cuenta promete borrarlo todo.
--
-- Va antes o después de publicar. Se puede repetir.
-- Se deshace con supabase/deshacer/0039.sql, que borra los mensajes.
-- ============================================================================

begin;
set local lock_timeout = '3s';

create table if not exists public.support_tickets (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  kind        text not null check (kind in ('problem', 'question', 'idea', 'other')),
  message     text not null check (char_length(message) between 1 and 2000),
  -- desde dónde escribe: ruta sin claves, ventana, navegador y versión
  context     jsonb not null default '{}'
    check (jsonb_typeof(context) = 'object' and char_length(context::text) <= 1000),
  status      text not null default 'open' check (status in ('open', 'done')),
  -- la pone la base de datos al cambiar `status`
  resolved_at timestamptz
);
create index if not exists support_tickets_status_idx on public.support_tickets (status, created_at desc);
-- para el límite por hora y para borrar una cuenta
create index if not exists support_tickets_user_idx on public.support_tickets (user_id, created_at desc);

-- Sin políticas: nadie la lee ni la escribe desde la app.
alter table public.support_tickets enable row level security;
revoke all on public.support_tickets from anon, authenticated;
grant all on public.support_tickets to service_role;

-- `status` manda: así no puede haber uno resuelto sin fecha, ni al revés
create or replace function public.date_support_ticket()
returns trigger language plpgsql set search_path = public
as $$
begin
  new.resolved_at := case when new.status = 'done' then coalesce(new.resolved_at, now()) end;
  return new;
end;
$$;
drop trigger if exists support_tickets_date on public.support_tickets;
create trigger support_tickets_date
  before insert or update on public.support_tickets
  for each row execute function public.date_support_ticket();

-- ok · limit. Cinco por persona y hora.
create or replace function public.file_support_ticket(who uuid, kind text, message text, context jsonb default '{}')
returns text language plpgsql set search_path = public
as $$
begin
  -- de uno en uno por persona: dos a la vez no se saltan la cuenta
  perform pg_advisory_xact_lock(hashtextextended('support:' || who, 0));
  if (select count(*) from support_tickets t
       where t.user_id = who and t.created_at > now() - interval '1 hour') >= 5 then
    return 'limit';
  end if;
  insert into support_tickets (user_id, kind, message, context)
  values (who, file_support_ticket.kind, file_support_ticket.message, coalesce(file_support_ticket.context, '{}'));
  return 'ok';
end;
$$;

revoke execute on function public.date_support_ticket(), public.file_support_ticket(uuid, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.file_support_ticket(uuid, text, text, jsonb) to service_role;

notify pgrst, 'reload schema';

commit;
