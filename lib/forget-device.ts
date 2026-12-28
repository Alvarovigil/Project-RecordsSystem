import { turnOffPush } from "@/lib/push";
import { setIconBadge } from "@/lib/platform";
import { clearSnapshots } from "@/lib/data/snapshot";
import { forgetExplore } from "@/lib/explore-memory";
import { NAV_KEY } from "@/lib/nav-history";
import { RECENTS_KEY, START_KEY } from "@/lib/site";

/**
 * Lo que este navegador guarda de quien ha entrado, fuera.
 *
 * La copia de tu biblioteca, lo que has buscado, por dónde has pasado y las
 * páginas que el service worker guarda para abrir sin conexión (entre ellas,
 * la tuya con tus discos), y los avisos, que dicen nombres. Las portadas y el código se quedan: no son de nadie.
 */
export async function forgetDevice(): Promise<void> {
  clearSnapshots();
  forgetExplore();
  setIconBadge(0);
  // sin red no se hace esperar a quien se va
  await Promise.race([turnOffPush(), new Promise((r) => setTimeout(r, 2000))]);
  try {
    localStorage.removeItem(RECENTS_KEY);
    localStorage.removeItem(START_KEY);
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
