/**
 * Entrar y salir: lo que se le pide al proveedor de identidad, en un solo sitio.
 *
 * Las pantallas nunca hablan con Supabase Auth: llaman a `useSession()`
 * (`signInWithGoogle`, `signOut`), y el hook llama a esto. Así, el día que
 * Rackr vaya dentro de una app de las tiendas (docs/app-nativa.md), el cambio
 * de cómo se entra es este archivo y nada más.
 *
 * Por qué hará falta cambiarlo: Google no deja iniciar sesión dentro de la
 * vista web de una app envuelta (la página de Google se niega a cargar ahí).
 * En la app nativa, `startGoogleSignIn` pedirá la cuenta con el inicio de
 * sesión nativo de Google y se la dará a Supabase con `signInWithIdToken`;
 * en la web sigue siendo la redirección de siempre.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { safeNext } from "@/lib/safe-next";

/**
 * Empieza a entrar con Google. En la web sale de la página y vuelve a
 * /auth/callback, que canjea el código y te deja en `next`.
 *
 * `window.location.origin` y no la dirección pública: el canje del código
 * necesita volver al mismo origen que lo pidió (el verificador PKCE vive en
 * una cookie de este dominio), y en una vista previa ese dominio no es
 * rackr.club.
 *
 * `prompt=select_account`: con dos cuentas de Google, entrar en silencio con
 * la que fuera metía a la persona en la estantería equivocada.
 */
export async function startGoogleSignIn(supabase: SupabaseClient, next?: string): Promise<void> {
  const back = next ? `?next=${encodeURIComponent(safeNext(next))}` : "";
  await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/auth/callback${back}`,
      queryParams: { prompt: "select_account" },
    },
  });
}

/** Cierra la sesión en el proveedor. Lo que se limpia en el dispositivo lo hace el hook. */
export async function endSession(supabase: SupabaseClient | null): Promise<void> {
  await supabase?.auth.signOut();
}
