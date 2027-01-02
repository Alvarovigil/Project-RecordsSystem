import { safeNext } from "@/lib/safe-next";

const HOME = "/admin";

/**
 * A dónde ir después de la contraseña: solo páginas del panel.
 *
 * Se mira la dirección ya resuelta, no el texto: «/admin/../otra» empieza bien
 * y sale del panel. La de entrar tampoco vale: sería volver a la puerta.
 */
export function adminNext(raw: unknown): string {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.includes("\\")) return HOME;
  const to = safeNext(raw, HOME);
  const path = to.split(/[?#]/)[0];
  if (path !== HOME && !path.startsWith(`${HOME}/`)) return HOME;
  if (/^\/admin\/+login(\/|$)/.test(path)) return HOME;
  return to;
}

/** La puerta, recordando a dónde se iba. */
export function adminLoginHref(next: unknown, error = false): string {
  const to = adminNext(next);
  const q = new URLSearchParams();
  if (error) q.set("error", "1");
  if (to !== HOME) q.set("next", to);
  return `/admin/login${q.size ? `?${q}` : ""}`;
}
