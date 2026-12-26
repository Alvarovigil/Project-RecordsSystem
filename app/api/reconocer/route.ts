import type { SupabaseClient } from "@supabase/supabase-js";
import { auddToken, identifyAudd } from "@/lib/audd-server";
import type { RecogniseReply } from "@/lib/recognise";
import { albumFor, type Mine, originalAlbum } from "@/lib/original-album";
import { charged, clipSeconds, type Heard, identify, MAX_BYTES, untilTomorrow } from "@/lib/recognise-server";
import { getSupabaseAdminClient, getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Qué canción suena. GET dice si está disponible para quien pregunta; POST
 * recibe unos segundos de sonido (`lib/recognise.ts`) y contesta.
 *
 * El fragmento se reenvía al servicio que reconoce y se olvida: ni se guarda
 * ni se apunta. Lo único que queda es cuántos segundos van (0032), porque es
 * gratis hasta tres horas de sonido al mes. Si no se puede contar, no se pregunta.
 */
export const maxDuration = 30;
/** segundos por persona: veinte aciertos a la primera, o seis canciones que no salen */
const PER_DAY = 300;
/** segundos entre todos, en 31 días: cinco minutos menos que las tres horas */
const PER_MONTH = 10_500;

const say = (error: string, message: string, status: number) => Response.json({ error, message }, { status });
const FAILED = "No se ha podido escuchar bien. Inténtalo otra vez.";

type Allowance = "ok" | "day" | "month";
async function allowance(admin: SupabaseClient, who: string, seconds: number, spend: boolean): Promise<Allowance | null> {
  const { data, error } = await admin.rpc("recognition_seconds", {
    who,
    seconds,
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
async function ownedBy(admin: SupabaseClient, who: string, artist: string): Promise<Mine[]> {
  const word = artist.match(/[\p{L}\p{N}]+/gu)?.sort((a, b) => b.length - a.length)[0];
  if (!word) return [];
  const { data } = await admin
    .from("list_items")
    .select("releases!inner(artist, title, tracklist), lists!inner(id)")
    .eq("lists.owner_id", who)
    .eq("lists.kind", "collection")
    .ilike("releases.artist", `%${word}%`)
    .abortSignal(AbortSignal.timeout(2000));
  return (data ?? []).map((d) => d.releases as unknown as Mine);
}

/** el sonido que han mandado, o la respuesta si no vale */
async function clipOf(req: Request): Promise<{ bytes: ArrayBuffer; seconds: number } | Response> {
  if (Number(req.headers.get("content-length")) > MAX_BYTES + 2000) return say("audio", FAILED, 413);
  const file = await req.formData().then(
    (f) => f.get("file"),
    () => null,
  );
  const bytes = file instanceof File && file.size <= MAX_BYTES ? await file.arrayBuffer() : null;
  const seconds = bytes ? clipSeconds(bytes) : 0;
  return bytes && seconds ? { bytes, seconds } : say("audio", FAILED, 400);
}

/** pregunta y contesta; `key`, para que no salga nunca en el registro */
async function answer(seconds: number, key: string, ask: () => Promise<Heard | null>, own: (artist: string) => Promise<Mine[]>) {
  // para saber cómo va, sin decir ni qué era ni de quién
  const start = Date.now();
  const note = (what: string) => `[reconocer] ${Math.round(seconds)} s de sonido, ${((Date.now() - start) / 1000).toFixed(1)} s: ${what}`;
  try {
    const heard = await ask();
    console.info(note(heard ? `acierto, confianza ${heard.sure}` : "no la conoce"));
    if (!heard) return Response.json({ kind: "none" } satisfies RecogniseReply);
    const { title, artist } = heard;
    const [original, mine] = await Promise.all([originalAlbum(title, artist), own(artist)]);
    const song = { title, artist, ...albumFor(heard, original, mine), at: 0, length: null, isrc: null };
    return Response.json({ kind: "match", song } satisfies RecogniseReply);
  } catch (e) {
    console.error(note((e as Error).message.replaceAll(key, "…")));
    return say("proveedor", FAILED, 502);
  }
}

export async function GET() {
  if (auddToken()) return Response.json({ on: true }, { headers: { "Cache-Control": "private, no-store" } });
  const admin = getSupabaseAdminClient();
  let on = false;
  if (process.env.AUDIOTAG_API_KEY && admin) {
    const who = await whoAsks();
    on = who !== null && (await allowance(admin, who, charged(12), false)) === "ok";
  }
  return Response.json({ on }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(req: Request) {
  // en pruebas, en local: ni sesión ni cuenta, que es la de producción
  const trial = auddToken();
  if (trial) {
    const clip = await clipOf(req);
    if (clip instanceof Response) return clip;
    return answer(clip.seconds, trial, () => identifyAudd(clip.bytes, trial), async () => []);
  }

  const key = process.env.AUDIOTAG_API_KEY;
  const admin = getSupabaseAdminClient();
  if (!key || !admin) return say("sin-clave", "Reconocer canciones todavía no está disponible.", 503);
  const who = await whoAsks();
  if (!who) return say("sin-sesion", "Para esto necesitas una cuenta.", 401);

  const clip = await clipOf(req);
  if (clip instanceof Response) return clip;
  const { bytes, seconds } = clip;

  const left = await allowance(admin, who, charged(seconds), true);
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

  return answer(seconds, key, () => identify(bytes, key), (artist) => ownedBy(admin, who, artist));
}
