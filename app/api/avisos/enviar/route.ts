import { noticeHref, noticeText } from "@/lib/notice-text";
import { type Device, pushKeys, sendTo } from "@/lib/push-server";
import { OPENED } from "@/lib/site";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

/**
 * La base de datos avisa aquí de que hay algo nuevo (0034), con su id.
 *
 * No lleva clave porque no hace falta: solo salen avisos que existen, recién
 * llegados y sin leer, y cada uno una vez. Contesta siempre lo mismo, para no
 * decir a quien pruebe ids cuáles existen.
 */
export const maxDuration = 30;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const RECENT = 10 * 60_000;

export async function POST(req: Request) {
  const done = () => Response.json({ ok: true });
  const admin = getSupabaseAdminClient();
  const body = (await req.json().catch(() => null)) as { id?: unknown } | null;
  const id = body?.id;
  if (!admin || typeof id !== "string" || !UUID.test(id)) return done();

  // quien lo marca lo manda: dos llamadas a la vez no suenan dos veces
  const { data: mine } = await admin
    .from("notifications")
    .update({ pushed_at: new Date().toISOString() })
    .eq("id", id)
    .is("pushed_at", null)
    .is("read_at", null)
    .gt("created_at", new Date(Date.now() - RECENT).toISOString())
    .select("user_id");
  const who = mine?.[0]?.user_id as string | undefined;
  if (!who) return done();

  const [notice, unread, devices] = await Promise.all([
    admin
      .from("notifications")
      .select("kind, list_id, profiles!notifications_actor_id_fkey(username, display_name), lists(title, slug, kind, profiles!lists_owner_id_fkey(username)), releases(slug, title, artist)")
      .eq("id", id)
      .maybeSingle(),
    admin.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", who).is("read_at", null),
    admin
      .from("push_subscriptions")
      .select("endpoint, p256dh, auth")
      .eq("user_id", who)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  const n = notice.data as any;
  if (!n || !devices.data?.length) return done();
  // aparte: hasta 0035 no hay ni columna ni avisos de estos
  const wish =
    n.kind === "shared-wishlist"
      ? await admin.from("notifications").select("wish_code").eq("id", id).maybeSingle()
      : null;

  try {
    const keys = await pushKeys(admin);
    const what = {
      kind: n.kind,
      actor: { username: n.profiles?.username ?? "" },
      listTitle: n.lists?.title,
      listSlug: n.lists?.slug,
      listOwner: n.lists?.profiles?.username,
      listKind: n.lists?.kind,
      release: n.releases ?? undefined,
      wishCode: wish?.data?.wish_code ?? undefined,
    };
    const message = {
      title: n.profiles?.display_name ?? "Rackr",
      body: noticeText(what),
      tag: `${n.kind}:${n.list_id ?? id}`,
      url: `${noticeHref(what)}?${OPENED}=${id}`,
      unread: unread.count ?? 1,
    };
    const gone: string[] = [];
    await Promise.all(
      (devices.data as Device[]).map(async (d) => {
        if ((await sendTo(d, message, keys)) === "gone") gone.push(d.endpoint);
      }),
    );
    if (gone.length) await admin.from("push_subscriptions").delete().in("endpoint", gone);
  } catch (e) {
    console.error(`[avisos] ${(e as Error).message}`);
  }
  return done();
}
