-- Deshacer 0033: «Sonando» deja de preguntar fuera; el buscador sigue igual. Lo
-- que ya gastó sigue contando en el total del mes.
begin;
set local lock_timeout = '3s';
drop function if exists public.recognition_sonando(uuid, int, int, int, int, boolean);
alter table public.recognitions_by_day drop column if exists sonando;
alter table public.recognitions_by_person drop column if exists sonando, drop column if exists sonando_day;
commit;
