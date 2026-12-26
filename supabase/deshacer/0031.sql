-- Deshacer 0031. Se pierde la cuenta de consultas gastadas, nada más.
-- Reconocer pasa a salir como no disponible.
begin;
set local lock_timeout = '3s';
drop function if exists public.recognition_allowance(uuid, int, int, boolean);
drop table if exists public.recognitions_by_person;
drop table if exists public.recognitions_by_day;
commit;
