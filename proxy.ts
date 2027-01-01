import { NextResponse, type NextRequest } from "next/server";
import { FAKE_SESSION } from "@/lib/dev-session";
import { LIST_PARAM, SHELF_HREF, isShelf } from "@/lib/shelf-address";
import { EDIT_PARAM } from "@/lib/site";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { refreshSession } from "@/lib/supabase/refresh";

/**
 * Lo que pasa antes de cualquier página: la sesión al día, y a cada cual su
 * casa. Con sesión, la portada es tu colección; sin ella, la colección es la de
 * ejemplo (ShelfDoor). Se decide aquí para no pintar una pantalla que no se va a ver, y en
 * un solo sitio: con dos, una sesión dudosa rebotaría entre las dos.
 */
export async function proxy(req: NextRequest) {
  const { signedIn, send } = await refreshSession(req);
  const to = elsewhere(req, signedIn);
  if (!to) return send(NextResponse.next({ request: { headers: req.headers } }));
  const away = NextResponse.redirect(new URL(to, req.url));
  away.headers.set("Cache-Control", "private, no-store");
  return send(away);
}

function elsewhere({ nextUrl }: NextRequest, signedIn: boolean): string | null {
  const accounts = isSupabaseConfigured && !FAKE_SESSION;
  // la de ejemplo está en /coleccion
  if (accounts && nextUrl.pathname === "/demo") return SHELF_HREF;
  if (signedIn) return nextUrl.pathname === "/" ? "/coleccion" : null;
  // sin cuentas en este sitio, la estantería es de quien la abre
  if (!isShelf(nextUrl.pathname) || !accounts) return null;
  // quien venía a un rack concreto, a verlo o a editarlo, entra y sigue; quien venía sin más ve la de ejemplo
  const asked = nextUrl.pathname !== SHELF_HREF || [EDIT_PARAM, LIST_PARAM].some((p) => nextUrl.searchParams.has(p));
  return asked ? `/entrar?next=${encodeURIComponent(nextUrl.pathname + nextUrl.search)}` : null;
}

export const config = {
  // las páginas; ni la API, que guarda sus cookies ella misma, ni los ficheros
  matcher: [
    "/((?!api/|auth/|_next/|.*\\.(?:png|jpe?g|webp|avif|gif|svg|ico|txt|xml|json|js|css|map|woff2?|mp3|mp4|glb|hdr|webmanifest)$).*)",
  ],
};
