import { getSupabaseAdminClient, getSupabaseServerClient } from "@/lib/supabase/server";
import { later } from "@/lib/later";
import { tellOwners } from "@/lib/support-notice";
import { readContext, readTicket } from "@/lib/support-server";

/**
 * «Escríbenos»: un mensaje para quien lleva Rackr Club.
 *
 * Contesta 201 solo si se ha guardado. Los errores van en `{ error }`, listos
 * para enseñar. El límite por hora lo cuenta la base de datos (0039), así que
 * vale aunque haya varios servidores.
 *
 * El aviso al móvil sale después de contestar: ni retrasa el envío ni lo estropea.
 */
export const maxDuration = 30;

const no = (error: string, status: number) => Response.json({ error }, { status });
const DOWN = "No se ha podido enviar. Inténtalo otra vez dentro de un rato.";

export async function POST(req: Request) {
  const sb = await getSupabaseServerClient();
  const admin = getSupabaseAdminClient();
  if (!sb || !admin) return no(DOWN, 503);
  const { data, error: unknown } = await sb.auth.getUser();
  // que no conteste quien lleva las cuentas no es que no tengas una
  if (unknown && (unknown.status ?? 500) >= 500) return no(DOWN, 503);
  if (!data.user) return no("Para escribirnos tienes que entrar en tu cuenta.", 401);

  const body: unknown = await req.json().catch(() => null);
  const ticket = readTicket(body);
  if ("error" in ticket) return no(ticket.error, 400);

  const { data: said, error } = await admin.rpc("file_support_ticket", {
    who: data.user.id,
    kind: ticket.kind,
    message: ticket.message,
    context: readContext(body, req.headers.get("user-agent")),
  });
  if (error) {
    console.error(`[support] ${error.code}`);
    return no(DOWN, 503);
  }
  if (said === "limit") return no("Has enviado varios mensajes seguidos. Dentro de una hora puedes escribir otro.", 429);
  if (said !== "ok") return no(DOWN, 503);
  later(() => tellOwners(admin, ticket.kind));
  return Response.json({ ok: true }, { status: 201 });
}
