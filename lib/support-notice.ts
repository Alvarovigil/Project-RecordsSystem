import type { SupabaseClient } from "@supabase/supabase-js";
import { OFFICIAL_ID } from "@/lib/official";
import { type Device, sendAll } from "@/lib/push-server";
import type { SupportKind } from "@/lib/support";

/**
 * A quién le suena el móvil cuando alguien escribe desde «Ayuda y contacto».
 * Por id, que no cambia de manos. Recibirlo no da acceso al panel: quién entra
 * lo decide lib/admin/auth.ts.
 */
export const TOLD = [
  OFFICIAL_ID, // @rackrclub
  "41febf9a-0555-4c6c-b920-3fcf67ef5d8f", // @alvaro
];

const A: Record<SupportKind, string> = {
  problem: "un problema",
  question: "una duda",
  idea: "una idea",
  other: "otra cosa",
};

/**
 * El aviso. No dice quién escribe ni qué: se ve con el teléfono bloqueado. No
 * mira qué notificaciones ha apagado cada uno, que son las de la comunidad.
 */
export async function tellOwners(admin: SupabaseClient, kind: SupportKind): Promise<void> {
  const [devices, open] = await Promise.all([
    admin.from("push_subscriptions").select("endpoint, p256dh, auth").in("user_id", TOLD).limit(20),
    admin.from("support_tickets").select("id", { count: "exact", head: true }).eq("status", "open"),
  ]);
  if (devices.error) throw new Error(`aviso de mensaje sin enviar: ${devices.error.code}`);
  const waiting = open.count ?? 0;
  await sendAll(admin, devices.data as Device[], {
    title: "Ayuda y contacto",
    body: `Nuevo mensaje: ${A[kind]}${waiting > 1 ? `. Hay ${waiting} sin atender` : ""}`,
    // siempre la misma: el nuevo ocupa el sitio del anterior en vez de apilarse
    tag: "support",
    url: "/admin/mensajes",
    unread: 0,
  });
}
