import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authTokenName, storedSessionIn } from "@/lib/auth-cookie";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "./env";

/** lo que se espera a la renovación: si no contesta, la página sale igual */
const PATIENCE = 4000;

/**
 * La sesión, puesta al día antes de pintar la página.
 *
 * El permiso caduca cada hora y se renueva gastando una llave de un solo uso.
 * Una página no puede escribir cookies: si lo renovaba ella, la llave nueva se
 * perdía, y quien tenía sesión se encontraba la portada, o fuera de su cuenta.
 * Aquí sí se guarda, y la página ya lo lee renovado.
 *
 * Sin cookie, o con el permiso en vigor, no se pregunta nada a nadie. Si la
 * llave ya no vale, la cookie se va; si no hay red, se queda, y lo reintenta
 * el navegador.
 */
export async function refreshSession(req: NextRequest) {
  const name = isSupabaseConfigured ? authTokenName(SUPABASE_URL) : null;
  const signedIn = () =>
    name !== null && storedSessionIn(name, req.cookies.getAll().map((c) => `${c.name}=`).join("; "), null);
  if (!signedIn()) return { signedIn: false, send: (res: NextResponse) => res };

  const fresh: Parameters<NextResponse["cookies"]["set"]>[] = [];
  const headers: Record<string, string> = {};
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list, extra) => {
        for (const { name, value, options } of list) {
          // la página de detrás lee estas: una cookie vacía parecería una sesión
          if (value) req.cookies.set(name, value);
          else req.cookies.delete(name);
          fresh.push([name, value, options]);
        }
        Object.assign(headers, extra);
      },
    },
  });
  await Promise.race([
    supabase.auth.getSession().catch(() => null),
    new Promise((done) => setTimeout(done, PATIENCE)),
  ]);

  return {
    signedIn: signedIn(),
    /** la respuesta, con las cookies nuevas si las hay */
    send(res: NextResponse) {
      for (const cookie of fresh) res.cookies.set(...cookie);
      for (const [key, value] of Object.entries(headers)) res.headers.set(key, value);
      return res;
    },
  };
}
