import { cookies } from "next/headers";
import { cache } from "react";
import { authTokenName, storedSessionIn } from "@/lib/auth-cookie";
import { FAKE_SESSION } from "@/lib/dev-session";

/**
 * ¿Trae este navegador una sesión? Mirando la cookie, sin preguntar a nadie.
 *
 * Sirve para pintar desde el servidor lo que toca, sin esperas ni parpadeos.
 * No es un permiso: puede estar caducada. Qué se puede leer o guardar lo sigue
 * decidiendo la base.
 */
export const hasSessionCookie = cache(async () => {
  if (FAKE_SESSION) return true;
  const name = authTokenName(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  if (!name) return false;
  // vacía es la que proxy.ts acaba de borrar
  const jar = (await cookies()).getAll().filter((c) => c.value);
  return storedSessionIn(name, jar.map((c) => `${c.name}=`).join("; "), null);
});
