-- Deshace 0039_escribenos.sql. Borra todos los mensajes recibidos.
-- El código publicado no se rompe: al enviar, dice que no se ha podido.
begin;
set local lock_timeout = '3s';
drop function if exists public.file_support_ticket(uuid, text, text, jsonb);
drop table if exists public.support_tickets;
drop function if exists public.date_support_ticket();
notify pgrst, 'reload schema';
commit;
