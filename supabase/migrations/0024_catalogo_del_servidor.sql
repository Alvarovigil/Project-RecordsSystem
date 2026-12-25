-- ============================================================================
-- El catálogo lo escribe el servidor.
--
-- Un disco es el mismo para todo el mundo: su título, su portada y sus
-- canciones salen en las estanterías de los demás. Como ya decía 0003, solo se
-- alimenta desde el servidor, que lee la ficha del catálogo por su cuenta.
--
-- ANTES DE APLICARLA:
--   1. Que esté publicado el código que la acompaña: la ruta de importar guarda
--      el disco (lib/catalogue-store.ts) y la app se lo pide cuando falta.
--   2. Que el servidor tenga SUPABASE_SERVICE_ROLE_KEY. Sin ella nadie podría
--      añadir un disco que no estuviera ya.
--
-- No cambia ni borra ningún disco de los que hay.
--
-- Se puede deshacer con:
--   grant insert on public.releases to authenticated;
--   create policy "con sesión puedes añadir discos al catálogo"
--     on public.releases for insert to authenticated with check (created_by = auth.uid());
-- ============================================================================

begin;

drop policy if exists "con sesión puedes añadir discos al catálogo" on public.releases;
revoke insert, update, delete, truncate on public.releases from anon, authenticated;

commit;
