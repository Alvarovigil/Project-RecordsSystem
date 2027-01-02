import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin/auth";
import { adminLoginHref, adminNext } from "@/lib/admin/next";
import { withResult, type Result } from "@/lib/admin/notices";
import { deletePerson, setSuspended, setVerified } from "@/lib/admin/people";
import { deleteRack, hideRack } from "@/lib/admin/racks";
import { cleanId } from "@/lib/admin/reads";
import { setReportResolved } from "@/lib/admin/reports";
import { setTicketStatus } from "@/lib/admin/tickets";

/**
 * Lo que el panel puede cambiar. Poco a propósito: atender, ocultar, suspender
 * y borrar; nada que reescriba en silencio la colección de alguien.
 *
 * - **Suspender no es borrar.** Casi todo motivo para actuar sobre una cuenta
 *   es provisional; la suspensión la deja fuera, lo deja todo en pie y se
 *   deshace mañana si era un error.
 * - **Lo que no tiene vuelta atrás se confirma**, y la confirmación se mira
 *   aquí, que es donde no se puede saltar.
 * - **Nada se da por hecho.** Cada función dice que sí solo si la base de datos
 *   lo ha confirmado.
 */
export async function POST(req: NextRequest) {
  const form = await req.formData();
  const to = (path: string) => NextResponse.redirect(new URL(path, req.nextUrl.origin), 303);
  const from = adminNext(form.get("desde"));
  if (!(await isAdmin())) return to(adminLoginHref(from));

  const id = cleanId(form.get("id")) ?? "";
  const confirmed = form.get("confirmado") === "si";
  const back = (result: Result, path = from) => to(withResult(path, result));
  const say = (ok: boolean, done: Result, error: Result) => back(ok ? done : error);

  switch (form.get("action")) {
    case "close-ticket":
      return say(await setTicketStatus(id, "done"), { done: "atendido" }, { error: "mensaje" });
    case "reopen-ticket":
      return say(await setTicketStatus(id, "open"), { done: "sin-atender" }, { error: "mensaje" });

    case "resolve-report":
      return say(await setReportResolved(id, true), { done: "resuelta" }, { error: "denuncia" });
    case "reopen-report":
      return say(await setReportResolved(id, false), { done: "reabierta" }, { error: "denuncia" });

    case "verify-user":
      return say((await setVerified(id, true)) === "ok", { done: "verificada" }, { error: "verificar" });
    case "unverify-user":
      return say((await setVerified(id, false)) === "ok", { done: "sin-verificar" }, { error: "verificar" });

    case "suspend-user": {
      if (!confirmed) return back({ error: "confirmar" });
      const r = await setSuspended(id, true);
      return back(r === "ok" ? { done: "suspendida" } : { error: r === "official" ? "oficial" : "suspender" });
    }
    case "unsuspend-user":
      return say((await setSuspended(id, false)) === "ok", { done: "reactivada" }, { error: "reactivar" });

    case "delete-user": {
      const r = await deletePerson(id, String(form.get("confirm") ?? ""));
      // su ficha ya no existe: se vuelve a la lista
      if (r === "ok") return back({ done: "cuenta-borrada" }, "/admin/personas");
      return back({ error: r === "official" ? "oficial" : r === "mismatch" ? "nombre" : "borrar" });
    }

    case "hide-rack":
      return say(await hideRack(id), { done: "rack-oculto" }, { error: "ocultar-rack" });
    case "delete-rack":
      if (!confirmed) return back({ error: "confirmar" });
      return say(await deleteRack(id), { done: "rack-borrado" }, { error: "borrar-rack" });

    default:
      return new Response("unknown action", { status: 400 });
  }
}
