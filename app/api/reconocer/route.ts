import { LISTENING } from "@/lib/listening";
import type { SupabaseClient } from "@supabase/supabase-js";
import { auddOn, identifyAudd } from "@/lib/audd-server";
import type { RecogniseReply } from "@/lib/recognise";
import { albumFor, type Mine, originalAlbum } from "@/lib/original-album";
import { charged, clipSeconds, type Heard, identify, MAX_BYTES, untilTomorrow } from "@/lib/recognise-server";
import { getSupabaseAdminClient, getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Qué canción suena. GET dice dónde está disponible para quien pregunta: `on`,
 * en el buscador; `sonando`, en «Sonando». POST recibe unos segundos de sonido
 * (`lib/recognise.ts`) y contesta; desde «Sonando», con `?desde=sonando`.
 *
 * El fragmento se reenvía al servicio que reconoce y se olvida: ni se guarda
 * ni se apunta. Lo único que queda es cuánto va gastado (0032, y 0033 con
 * AudD). Si no se puede contar, no se pregunta.
 */
export const maxDuration = 30;

/**
 * AudioTag cuenta segundos de sonido: gratis hasta tres horas al mes (10.800), y
 * aquí cinco minutos menos. Todo va a la misma cuenta (0032); «Sonando» deja de
 * preguntar antes, cuando entre todos se llega a `sonando`, y el resto queda
 * para el buscador. El día de una persona, cuarenta canciones, es de los dos.
 */
const TAG = { perDay: 600, perMonth: 10_500, sonando: 7_000 };
/**
 * AudD cuenta consultas: mil al mes en el plan, y las de más se cobran. Aquí,
 * menos, por lo que se gaste en desarrollo. En 31 días seguidos, así que da
 * igual qué día empiece su mes. Se apuntan a quince, como lo de AudioTag: al
 * cambiar de uno a otro, lo gastado sigue contando.
 */
const CALL = 15;
const AUDD = { perDay: 20 * CALL, perMonth: 950 * CALL };
/** una tarde de discos que el oído local no conoce; y al buscador siempre le quedan 350 */
const SONANDO = { perDay: 40 * CALL, perMonth: 600 * CALL };

const say = (error: string, message: string, status: number) => Response.json({ error, message }, { status });
const FAILED = "No se ha podido escuchar bien. Inténtalo otra vez.";
const NOT_YET = "Reconocer canciones todavía no está disponible.";

type Allowance = "ok" | "day" | "month";
/** ¿cabe? null si no se puede saber */
async function allowance(
  admin: SupabaseClient,
  who: string,
  { sonando, audd, seconds, spend }: { sonando: boolean; audd: boolean; seconds: number; spend: boolean },
): Promise<Allowance | null> {
  const { perDay, perMonth } = audd ? AUDD : { ...TAG, perMonth: sonando ? TAG.sonando : TAG.perMonth };
  const cost = audd ? CALL : charged(seconds);
  // la cuenta aparte de «Sonando» (0033) es solo para AudD
  const { data, error } = sonando && audd
    ? await admin.rpc("recognition_sonando", {
        who,
        seconds: cost,
        per_day: SONANDO.perDay,
        sonando_month: SONANDO.perMonth,
        per_month: perMonth,
        spend,
      })
    : await admin.rpc("recognition_seconds", { who, seconds: cost, per_day: perDay, per_month: perMonth, spend });
  return error ? null : (data as Allowance);
}

/**
 * En desarrollo no hay cuenta, porque la base de datos es la de producción. Pero
 * «Sonando» abierto una tarde se comería la prueba: se cuenta en memoria.
 */
const local = globalThis as { sonandoToday?: { day: number; n: number } };
function trialAllowance(spend: boolean): Allowance {
  const day = Math.floor(Date.now() / 864e5);
  if (local.sonandoToday?.day !== day) local.sonandoToday = { day, n: 0 };
  if ((local.sonandoToday.n + 1) * CALL > SONANDO.perDay) return "day";
  if (spend) local.sonandoToday.n++;
  return "ok";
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
  // si comparte la colección, los de todos; sin la 0037, los suyos
  const { data: me } = await admin.from("collection_members").select("group_id").eq("user_id", who).maybeSingle();
  const { data: circle } = me
    ? await admin.from("collection_members").select("user_id").eq("group_id", me.group_id)
    : { data: null };
  const { data } = await admin
    .from("list_items")
    .select("releases!inner(artist, title, tracklist), lists!inner(id)")
    .in("lists.owner_id", circle?.length ? circle.map((m) => m.user_id) : [who])
    .eq("lists.kind", "collection")
    .ilike("releases.artist", `%${word}%`)
    .abortSignal(AbortSignal.timeout(2000));
  return (data ?? []).map((d) => d.releases as unknown as Mine);
}

export async function GET() {
  const audd = auddOn();
  const reply = (on: boolean, sonando: boolean) =>
    // con ruido de sala, AudD acierta con ocho segundos; AudioTag necesita doce
    Response.json({ on, sonando, clip: audd ? 8 : 12 }, { headers: { "Cache-Control": "private, no-store" } });
  if (!LISTENING) return reply(false, false);
  if (audd?.trial) return reply(true, trialAllowance(false) === "ok");

  const admin = getSupabaseAdminClient();
  if (!(audd || process.env.AUDIOTAG_API_KEY) || !admin) return reply(false, false);
  const who = await whoAsks();
  if (!who) return reply(false, false);
  const room = async (sonando: boolean) =>
    (await allowance(admin, who, { sonando, audd: Boolean(audd), seconds: 12, spend: false })) === "ok";
  const [on, sonando] = await Promise.all([room(false), room(true)]);
  return reply(on, sonando);
}

export async function POST(req: Request) {
  const sonando = new URL(req.url).searchParams.get("desde") === "sonando";
  const audd = auddOn();
  const key = audd?.token ?? process.env.AUDIOTAG_API_KEY;
  // en pruebas, en local: ni sesión ni cuenta, que es la de producción
  const admin = audd?.trial ? null : getSupabaseAdminClient();
  if (!LISTENING || !key || (!admin && !audd?.trial)) return say("sin-clave", NOT_YET, 503);
  const who = admin && (await whoAsks());
  if (admin && !who) return say("sin-sesion", "Para esto necesitas una cuenta.", 401);

  if (Number(req.headers.get("content-length")) > MAX_BYTES + 2000) return say("audio", FAILED, 413);
  const file = await req.formData().then(
    (f) => f.get("file"),
    () => null,
  );
  const bytes = file instanceof File && file.size <= MAX_BYTES ? await file.arrayBuffer() : null;
  const seconds = bytes ? clipSeconds(bytes) : 0;
  if (!bytes || !seconds) return say("audio", FAILED, 400);

  const left =
    admin && who
      ? await allowance(admin, who, { sonando, audd: Boolean(audd), seconds, spend: true })
      : sonando
        ? trialAllowance(true)
        : "ok";
  if (left === null) {
    console.error("[reconocer] no se puede llevar la cuenta");
    return say("sin-cuenta", NOT_YET, 503);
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

  // para saber cómo va, sin decir ni qué era ni de quién
  const start = Date.now();
  const note = (what: string) =>
    `[reconocer] ${sonando ? "Sonando, " : ""}${Math.round(seconds)} s de sonido, ${((Date.now() - start) / 1000).toFixed(1)} s: ${what}`;
  try {
    const heard = await (audd ? identifyAudd(bytes, seconds, audd.token) : identify(bytes, key));
    console.info(note(heard ? `acierto, confianza ${heard.sure}` : "no la conoce"));
    if (!heard) return Response.json({ kind: "none" } satisfies RecogniseReply);
    const { title, artist, live, at = null, length = null, isrc = null } = heard;
    const [original, mine] = await Promise.all([
      live ?? originalAlbum(title, artist),
      admin && who ? ownedBy(admin, who, artist) : [],
    ]);
    const song = { title, artist, ...albumFor(heard, original, mine), at, length, isrc };
    return Response.json({ kind: "match", song } satisfies RecogniseReply);
  } catch (e) {
    console.error(note((e as Error).message.replaceAll(key, "…")));
    return say("proveedor", FAILED, 502);
  }
}
