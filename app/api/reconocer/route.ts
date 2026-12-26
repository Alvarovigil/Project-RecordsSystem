import type { SupabaseClient } from "@supabase/supabase-js";
import type { RecogniseReply } from "@/lib/recognise";
import { type Appearance, identify, isClip, MAX_BYTES, pickAppearance, toSong, untilTomorrow } from "@/lib/recognise-server";
import { getSupabaseAdminClient, getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Qué canción suena. GET dice si está disponible para quien pregunta; POST
 * recibe unos segundos de sonido (`lib/recognise.ts`) y contesta.
 *
 * El fragmento se reenvía al servicio que reconoce y se olvida: ni se guarda
 * ni se apunta. Lo único que queda es cuántas van (0031), porque es gratis hasta
 * tres horas de sonido al mes. Si no se puede contar, no se pregunta.
 */
export const maxDuration = 30;
const PER_DAY = 10;
/**
 * Entre todos, en 31 días. A doce segundos son 2 h 20 min de las 3 h; y si allí
 * redondean cada una a quince, 2 h 55 min.
 */
const PER_MONTH = 700;

const say = (error: string, message: string, status: number) => Response.json({ error, message }, { status });
const FAILED = "No se ha podido escuchar bien. Inténtalo otra vez.";

type Allowance = "ok" | "day" | "month";
async function allowance(admin: SupabaseClient, who: string, spend: boolean): Promise<Allowance | null> {
  const { data, error } = await admin.rpc("recognition_allowance", {
    who,
    per_day: PER_DAY,
    per_month: PER_MONTH,
    spend,
  });
  return error ? null : (data as Allowance);
}

async function whoAsks() {
  const sb = await getSupabaseServerClient();
  const { data } = (await sb?.auth.getUser()) ?? { data: null };
  return data?.user?.id ?? null;
}

/** los discos de ese artista que ya tiene, para decir el suyo; si falla, da igual */
async function ownedBy(admin: SupabaseClient, who: string, found: Appearance[]) {
  const word = found[0].artist.match(/[\p{L}\p{N}]+/gu)?.sort((a, b) => b.length - a.length)[0];
  if (!word || new Set(found.map((f) => f.album)).size < 2) return [];
  const { data } = await admin
    .from("list_items")
    .select("releases!inner(artist, title), lists!inner(id)")
    .eq("lists.owner_id", who)
    .eq("lists.kind", "collection")
    .ilike("releases.artist", `%${word}%`)
    .abortSignal(AbortSignal.timeout(2000));
  return (data ?? []).map((d) => d.releases as unknown as { artist: string; title: string });
}

export async function GET() {
  const admin = getSupabaseAdminClient();
  let on = false;
  if (process.env.AUDIOTAG_API_KEY && admin) {
    const who = await whoAsks();
    on = who !== null && (await allowance(admin, who, false)) === "ok";
  }
  return Response.json({ on }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(req: Request) {
  const key = process.env.AUDIOTAG_API_KEY;
  const admin = getSupabaseAdminClient();
  if (!key || !admin) return say("sin-clave", "Reconocer canciones todavía no está disponible.", 503);
  const who = await whoAsks();
  if (!who) return say("sin-sesion", "Para esto necesitas una cuenta.", 401);

  if (Number(req.headers.get("content-length")) > MAX_BYTES + 2000) return say("audio", FAILED, 413);
  const file = await req.formData().then(
    (f) => f.get("file"),
    () => null,
  );
  const bytes = file instanceof File && file.size <= MAX_BYTES ? await file.arrayBuffer() : null;
  if (!bytes || !isClip(bytes)) return say("audio", FAILED, 400);

  const left = await allowance(admin, who, true);
  if (left === null) {
    console.error("[reconocer] no se puede llevar la cuenta");
    return say("sin-cuenta", "Reconocer canciones todavía no está disponible.", 503);
  }
  if (left !== "ok") {
    const retryAfter = untilTomorrow();
    const message =
      left === "day"
        ? "Has llegado al tope de canciones de hoy. Mañana puedes seguir."
        : "Este mes ya no podemos reconocer más canciones.";
    return Response.json(
      { error: "tope", message, retryAfter },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    );
  }

  try {
    const found = await identify(bytes, key);
    const song = found && toSong(pickAppearance(found, await ownedBy(admin, who, found)));
    return Response.json((song ? { kind: "match", song } : { kind: "none" }) satisfies RecogniseReply);
  } catch (e) {
    console.error("[reconocer]", (e as Error).message.replaceAll(key, "…"));
    return say("proveedor", FAILED, 502);
  }
}
