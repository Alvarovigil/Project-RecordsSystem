import { pushKeys, readDevice } from "@/lib/push-server";
import { getSupabaseAdminClient, getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Los avisos en este aparato. GET da la firma pública con la que el navegador
 * se apunta (`key: null`, aquí no se puede); POST lo apunta y DELETE lo borra.
 */

async function whoAsks() {
  const sb = await getSupabaseServerClient();
  const { data } = (await sb?.auth.getUser()) ?? { data: null };
  return data?.user?.id ?? null;
}

const no = (status: number) => Response.json({ ok: false }, { status });

export async function GET() {
  const reply = (key: string | null) =>
    Response.json({ key }, { headers: { "Cache-Control": "private, no-store" } });
  const admin = getSupabaseAdminClient();
  if (!admin || !(await whoAsks())) return reply(null);
  try {
    return reply((await pushKeys(admin)).publicKey);
  } catch {
    // sin 0034 no hay avisos que ofrecer
    return reply(null);
  }
}

export async function POST(req: Request) {
  const admin = getSupabaseAdminClient();
  if (!admin) return no(503);
  const who = await whoAsks();
  if (!who) return no(401);
  const device = readDevice(await req.json().catch(() => null));
  if (!device) return no(400);
  // el mismo teléfono con otra cuenta pasa a ser de la nueva
  const { error } = await admin
    .from("push_subscriptions")
    .upsert({ ...device, user_id: who }, { onConflict: "endpoint" });
  return error ? no(503) : Response.json({ ok: true });
}

/** sin sesión a propósito: se llama al salir, y la dirección solo la sabe ese aparato */
export async function DELETE(req: Request) {
  const admin = getSupabaseAdminClient();
  if (!admin) return no(503);
  const body = (await req.json().catch(() => null)) as { endpoint?: unknown } | null;
  if (typeof body?.endpoint !== "string") return no(400);
  const { error } = await admin.from("push_subscriptions").delete().eq("endpoint", body.endpoint);
  return error ? no(503) : Response.json({ ok: true });
}
