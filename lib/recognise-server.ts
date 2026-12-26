import { sameArtist, sameTitle } from "@/lib/find-owned";
import type { Song } from "@/lib/recognise";

/**
 * Lo que la ruta de reconocer necesita saber y no depende de la sesión: qué audio
 * se acepta, cómo se pregunta y cómo se lee la respuesta. Solo servidor.
 */

/** doce segundos de lo que manda `recognise()` son medio mega */
export const MAX_BYTES = 1_300_000;
const MIN_SECONDS = 3;
const MAX_SECONDS = 12.5;

/**
 * ¿Es un WAV como los que hace `wavOf`? Se mira por dentro y no por el tipo que
 * diga traer: cada envío gasta tiempo del mes, y a un tercero solo sale sonido.
 */
export function isClip(bytes: ArrayBuffer): boolean {
  if (bytes.byteLength < 44 || bytes.byteLength > MAX_BYTES) return false;
  const v = new DataView(bytes);
  const text = (at: number) => String.fromCharCode(...new Uint8Array(bytes, at, 4));
  if (text(0) !== "RIFF" || text(8) !== "WAVE" || text(12) !== "fmt " || text(36) !== "data") return false;
  const rate = v.getUint32(24, true);
  const data = v.getUint32(40, true);
  const long = data / 2 / rate;
  return (
    v.getUint32(16, true) === 16 &&
    v.getUint16(20, true) === 1 && // PCM
    v.getUint16(22, true) === 1 && // mono
    v.getUint16(34, true) === 16 &&
    rate >= 8000 &&
    rate <= 48_000 &&
    data === bytes.byteLength - 44 &&
    long >= MIN_SECONDS &&
    long <= MAX_SECONDS
  );
}

type Loose = Record<string, any>;
const text = (s: unknown) => (typeof s === "string" ? s.trim() : "");

/** lo que se sabe de un disco donde sale la canción */
export type Appearance = { title: string; artist: string; album: string; year: number | null };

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
 * El resultado: «wait» si aún no está, null si no la conoce, o los discos donde
 * sale. Cada pista llega como [título, artista, álbum, año].
 */
export function readResult(reply: unknown): "wait" | Appearance[] | null {
  const r = reply as Loose | null;
  if (refused(r)) throw refusal(r);
  const result = text(r!.result).toLowerCase().replace(/[\s_-]+/g, " ");
  if (result === "wait") return "wait";
  if (result === "not found") return null;
  if (result !== "found") throw new Error(`resultado desconocido: ${result.slice(0, 40) || "vacío"}`);

  // si en el trozo suenan dos, la más segura. No dicen hasta dónde llega la
  // escala de confianza: sirve para comparar, no para descartar
  const heard = (Array.isArray(r!.data) ? r!.data : [])
    .map((d: Loose) => ({ sure: Number(d?.confidence) || 0, albums: appearances(d?.tracks) }))
    .filter((d) => d.albums.length > 0)
    .sort((a, b) => b.sure - a.sure);
  if (heard.length === 0) throw new Error("acierto sin pistas que se entiendan");
  return heard[0].albums;
}

const appearances = (tracks: unknown): Appearance[] =>
  (Array.isArray(tracks) ? tracks : [])
    .filter(Array.isArray)
    .map(([title, artist, album, year]) => ({
      title: text(title),
      artist: text(artist),
      album: text(album),
      year: Number(year) >= 1900 && Number(year) < 2100 ? Number(year) : null,
    }))
    .filter((t) => t.title && t.artist);

const COMPILATION =
  /(?<!\p{L})(greatest|best of|hits|anthology|antología|collection|colección|essentials?|compilation|recopilatorio|lo mejor|(grandes|sus) éxitos|éxitos|singles|classics|clásicos|now that'?s what|top \d+|ultimate|definitive|box ?set|playlist|karaoke|tribute|tributo|various|varios)(?!\p{L})|^gold$/iu;
const LIVE = /\(live|\[live|(?<!\p{L})live (at|in|from|on)(?!\p{L})|[-–—:] live(?!\p{L})|(en directo|en vivo|unplugged)(?!\p{L})/iu;

/** 0, un disco suyo; 1, un directo; 2, un recopilatorio; 3, no se sabe */
const kindOf = ({ album }: Appearance) => (!album ? 3 : COMPILATION.test(album) ? 2 : LIVE.test(album) ? 1 : 0);

/**
 * De todos los discos donde sale, cuál se dice: uno que ya tengas; si no, el
 * original antes que un directo o un recopilatorio, y de esos el más antiguo.
 */
export function pickAppearance(all: Appearance[], owned: { artist: string; title: string }[] = []): Appearance {
  const yours = all.filter((a) =>
    owned.some((o) => sameTitle(a.album, o.title) !== null && sameArtist(a.artist, o.artist)),
  );
  const from = yours.length > 0 ? yours : all;
  const kind = Math.min(...from.map(kindOf));
  const best = from.filter((a) => kindOf(a) === kind).sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999));
  const first = best[0];
  // el single se llama como la canción y sale a la vez que el álbum: mejor el álbum
  if (sameTitle(first.album, first.title) === null) return first;
  return (
    best.find((a) => first.year && a.year && a.year - first.year <= 1 && sameTitle(a.album, a.title) === null) ?? first
  );
}

export const toSong = ({ title, artist, album }: Appearance): Song => ({
  title,
  artist,
  album,
  at: 0,
  length: null,
  cover: null,
  isrc: null,
});

const SERVICE = "https://audiotag.info/api";
/** todo, del envío a la respuesta: hay alguien delante esperando */
const PATIENCE = 20_000;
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
): Promise<Appearance[] | null> {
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
  for (let n = 0; ; n++) {
    await new Promise((r) => setTimeout(r, pause(n)));
    if (signal.aborted) throw new Error("tarda demasiado");
    // un corte, un «ahora no» o una respuesta rota no pierden lo ya enviado
    const reply = await ask({ action: "get_result", token })
      .then((r) => (r.status === 429 || r.status >= 500 ? null : r.json()))
      .catch(() => null);
    const result = reply === null ? "wait" : readResult(reply);
    if (result !== "wait") return result;
  }
}

/** segundos hasta que empieza otro día en la base de datos (UTC) */
export const untilTomorrow = (now = Date.now()) => Math.ceil((864e5 - (now % 864e5)) / 1000);
