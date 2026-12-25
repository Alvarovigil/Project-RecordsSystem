import { clearSnapshots } from "@/lib/data/snapshot";
import { NAV_KEY } from "@/lib/nav-history";
import { RECENTS_KEY } from "@/lib/site";

/**
 * Lo que este navegador guarda de quien ha entrado, fuera.
 *
 * La copia de tu biblioteca, lo que has buscado, por dónde has pasado y las
 * páginas que el service worker guarda para abrir sin conexión (entre ellas,
 * la tuya con tus discos). Las portadas y el código se quedan: no son de nadie.
 */
export async function forgetDevice(): Promise<void> {
  clearSnapshots();
  try {
    localStorage.removeItem(RECENTS_KEY);
    sessionStorage.removeItem(NAV_KEY);
  } catch {
    /* sin almacén no hay nada que borrar */
  }
  try {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith("rackr-pages")).map((k) => caches.delete(k)));
  } catch {
    /* sin https o en privado no hay caché */
  }
}
