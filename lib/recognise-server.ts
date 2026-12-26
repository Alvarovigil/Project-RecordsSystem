import type { Album } from "@/lib/original-album";
import { cleanName } from "@/lib/song-query";

/**
 * Lo que la ruta de reconocer necesita saber y no depende de la sesión: qué audio
 * se acepta, cómo se pregunta y cómo se lee la respuesta. Solo servidor.
 */

/** treinta segundos de lo que manda `recognise()` son 1,3 MB; esto, al doble de calidad */
export const MAX_BYTES = 2_700_000;
const MIN_SECONDS = 3;
const MAX_SECONDS = 30.5;

/**
 * Los segundos de un WAV como los que hace `wavOf`; 0 si es otra cosa. Se mira por dentro y no por el tipo que
 * diga traer: cada envío gasta tiempo del mes, y a un tercero solo sale sonido.
 */
export function clipSeconds(bytes: ArrayBuffer): number {
  if (bytes.byteLength < 44 || bytes.byteLength > MAX_BYTES) return 0;
  const v = new DataView(bytes);
  const text = (at: number) => String.fromCharCode(...new Uint8Array(bytes, at, 4));
  if (text(0) !== "RIFF" || text(8) !== "WAVE" || text(12) !== "fmt " || text(36) !== "data") return 0;
  const rate = v.getUint32(24, true);
  const data = v.getUint32(40, true);
  const long = data / 2 / rate;
  const good =
    v.getUint32(16, true) === 16 &&
    v.getUint16(20, true) === 1 && // PCM
    v.getUint16(22, true) === 1 && // mono
    v.getUint16(34, true) === 16 &&
    rate >= 8000 &&
    rate <= 48_000 &&
    data === bytes.byteLength - 44 &&
    long >= MIN_SECONDS &&
    long <= MAX_SECONDS;
  return good ? long : 0;
}

/** lo que se apunta: no dicen cómo redondean, así que de quince en quince hacia arriba */
export const charged = (seconds: number) => Math.ceil(Math.floor(seconds) / 15) * 15;

type Loose = Record<string, any>;
const text = (s: unknown) => (typeof s === "string" ? s.trim() : "");

/**
 * Lo que suena. El álbum que dicen no se mira: es cualquiera donde salga, y casi
 * siempre un recopilatorio (ver lib/original-album).
 */
export type Heard = {
  title: string;
  artist: string;
  sure: number;
  /** lo que solo sabe decir AudD: por dónde iba al empezar el trozo, lo que dura… */
  at?: number | null;
  length?: number | null;
  isrc?: string | null;
  /** el disco, si es un directo */
  live?: Album | null;
};

/** un «no» del servicio, con lo que diga. Va al registro del servidor, nunca a la pantalla */
const refusal = (r: Loose | null) => {
  const why = r?.error ?? r?.message ?? "sin explicación";
  return new Error(`dice que no: ${(typeof why === "string" ? why : JSON.stringify(why)).slice(0, 200)}`);
};
const refused = (r: Loose | null) => !r || typeof r !== "object" || r.success === false || Boolean(r.error);

/** el resguardo con el que se pregunta luego por el resultado */
export function readTicket(reply: unknown): string {
  const r = reply as Loose | null;
  const token = r?.token;
  if (refused(r) || !(typeof token === "string" || typeof token === "number") || token === "") throw refusal(r);
  return String(token);
}

/**
 * El resultado: «wait» si aún no está, null si no la conoce, o la canción. Cada
 * pista llega como [título, artista, álbum, año], una por disco donde sale.
 */
export function readResult(reply: unknown): "wait" | Heard | null {
  const r = reply as Loose | null;
  if (refused(r)) throw refusal(r);
  const result = text(r!.result).toLowerCase().replace(/[\s_-]+/g, " ");
  if (result === "wait") return "wait";
  if (result === "not found") return null;
  if (result !== "found") throw new Error(`resultado desconocido: ${result.slice(0, 40) || "vacío"}`);

  // la más segura primero. No dicen hasta dónde llega la escala de confianza:
  // sirve para comparar, no para descartar
  const heard = (Array.isArray(r!.data) ? r!.data : [])
    .flatMap((d: Loose) =>
      (Array.isArray(d?.tracks) ? d.tracks : [])
        .filter((t: unknown) => Array.isArray(t) && text(t[0]))
        .map((t: unknown[]) => ({ title: titleOf(text(t[0])), artist: text(t[1]), sure: Number(d.confidence) || 0 })),
    )
    .sort((a, b) => b.sure - a.sure);
  if (heard.length === 0) throw new Error("acierto sin pistas que se entiendan");
  // «Dreams», de «VA», puede ser cualquiera: no es haberla reconocido
  return heard.find((h) => !isNobody(h.artist)) ?? null;
}

/** «V/A», «<unknown>»… y lo que no lleva ni una letra, salvo «!!!», que es un grupo */
const NOBODY = new Set(
  " va various variousartists varios variosartistas unknown unknownartist desconocido artistadesconocido na none null".split(" "),
);
const isNobody = (artist: string) => NOBODY.has(artist.toLowerCase().replace(/[^\p{L}\p{N}!]/gu, ""));

/** de qué versión de tienda o de qué archivo salió: no es parte del título */
const COPY = "(?:radio|single|album|video|short|extended|clean|explicit|original)?\\s*(?:edit|version|mix)|(?:official\\s+)?(?:music\\s+)?(?:video|audio|lyrics?)|explicit|clean";
const COPY_ASIDE = new RegExp(`\\s*[([](?:${COPY})[)\\]]`, "gi");
const COPY_TAIL = new RegExp(`\\s+[-–—]\\s+(?:${COPY})$`, "i");
/** título y artista como se enseñan, o null si no hay artista de verdad */
export const cleanHeard = (title: string, artist: string) =>
  title && !isNobody(artist) ? { title: titleOf(title), artist } : null;
/** «Feel Good Inc [single Edit]» → «Feel Good Inc» */
const titleOf = (title: string) => cleanName(title.replace(COPY_ASIDE, "").replace(COPY_TAIL, "")) || title;

const SERVICE = "https://audiotag.info/api";
/** todo, del envío a la respuesta: hay alguien delante esperando */
const PATIENCE = 18_000;
/** no dicen cuánto tarda ni cada cuánto preguntar: seguido al principio, y luego menos */
const pauses = (n: number) => Math.min(1000 + n * 400, 3000);

/**
 * Manda el sonido y espera el resultado. Se envía una sola vez, porque cada
 * envío descuenta tiempo del mes; preguntar por él se repite aunque alguna
 * falle por el camino.
 */
export async function identify(
  clip: ArrayBuffer,
  apikey: string,
  { patience = PATIENCE, pause = pauses }: { patience?: number; pause?: (n: number) => number } = {},
): Promise<Heard | null> {
  const end = Date.now() + patience;
  const signal = AbortSignal.timeout(patience);
  const ask = (fields: Record<string, string | Blob>) => {
    const body = new FormData();
    for (const [name, value] of Object.entries({ apikey, ...fields })) {
      if (typeof value === "string") body.append(name, value);
      else body.append(name, value, "clip.wav");
    }
    return fetch(SERVICE, { method: "POST", body, cache: "no-store", signal });
  };

  const sent = await ask({ action: "identify", file: new Blob([clip], { type: "audio/wav" }) });
  const token = readTicket(await sent.json().catch(() => ({ error: `HTTP ${sent.status}` })));
  let unanswered = 0;
  for (let n = 0; ; n++) {
    await new Promise((r) => setTimeout(r, Math.max(0, Math.min(pause(n), end - Date.now()))));
    // de quién es la culpa: si contesta «espera», el atasco es suyo
    if (signal.aborted || Date.now() >= end)
      throw new Error(`tarda demasiado: ${n - unanswered} veces «espera» y ${unanswered} sin respuesta`);
    // un corte, un «ahora no» o una respuesta rota no pierden lo ya enviado
    const reply = await ask({ action: "get_result", token })
      .then((r) => (r.status === 429 || r.status >= 500 ? null : r.json()))
      .catch(() => null);
    if (reply === null) unanswered++;
    const result = reply === null ? "wait" : readResult(reply);
    if (result !== "wait") return result;
  }
}

/** segundos hasta que empieza otro día en la base de datos (UTC) */
export const untilTomorrow = (now = Date.now()) => Math.ceil((864e5 - (now % 864e5)) / 1000);
