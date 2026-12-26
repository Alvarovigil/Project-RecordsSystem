/**
 * Qué canción suena, a partir de unos segundos de micro.
 *
 * Recibe un micro que ya está abierto (`openMicrophone()` en lib/platform) y no
 * lo cierra: es de quien lo abrió. Graba unos segundos, los manda a
 * `/api/reconocer` y no guarda nada.
 *
 * Cada llamada cuesta dinero y tiene tope por persona y día: se llama cuando
 * alguien lo pide o cuando cambia la canción, no en bucle.
 */

export type Song = {
  title: string;
  artist: string;
  album: string;
  /**
   * segundos: por dónde va la canción. Al volver de `recognise()` ya cuenta lo
   * que se ha tardado en preguntar, así que es «ahora».
   */
  at: number;
  /** segundos que dura; null si no se sabe */
  length: number | null;
  /** lista para un <img>; null si no hay */
  cover: string | null;
  isrc: string | null;
};

export type RecogniseReply = { kind: "match"; song: Song } | { kind: "none" };

/**
 * Por qué no se ha podido preguntar. «No la conocemos» no es un error:
 * `recognise` devuelve null.
 *
 * - `off`: no está disponible (503)
 * - `session`: hace falta entrar (401)
 * - `limit`: se ha llegado al tope (429); `retryAfter`, en segundos
 * - `failed`: ha fallado algo por el camino; se puede volver a probar
 */
export class RecogniseError extends Error {
  constructor(
    readonly reason: "off" | "session" | "limit" | "failed",
    message: string,
    readonly retryAfter: number | null = null,
  ) {
    super(message);
    this.name = "RecogniseError";
  }
}
const FAILED = "No se ha podido escuchar bien. Inténtalo otra vez.";

/** ¿Está disponible para quien usa la app ahora mismo? Si no se sabe, no. */
export async function recogniseAvailable(): Promise<boolean> {
  try {
    const r = await fetch("/api/reconocer", { cache: "no-store" });
    return r.ok && (await r.json()).on === true;
  } catch {
    return false;
  }
}

/** lo que se graba: a partir de doce no se escucha, y con menos falla más */
export const CLIP_SECONDS = 9;
/** de sobra para reconocer una canción, y un envío de medio mega */
export const CLIP_RATE = 22_050;
/** por debajo de esto no hay música: no se gasta una consulta en un silencio */
const SILENCE_DB = -60;

/**
 * La canción que suena, o null si no se reconoce (o no suena nada). Tarda unos
 * diez o doce segundos. Falla con `RecogniseError`, o con `AbortError` si se
 * cancela con `signal`.
 */
export async function recognise(
  stream: MediaStream,
  { signal }: { signal?: AbortSignal } = {},
): Promise<Song | null> {
  signal?.throwIfAborted();
  let clip: Blob | null;
  // `at` llega contado hasta el final de lo grabado: desde ahí se suma
  let heard = 0;
  try {
    const recorded = await record(stream, signal);
    heard = performance.now();
    clip = await toWav(recorded);
  } catch (e) {
    signal?.throwIfAborted();
    throw e instanceof RecogniseError ? e : new RecogniseError("failed", FAILED);
  }
  signal?.throwIfAborted();
  if (!clip) return null;

  const body = new FormData();
  body.append("file", clip, "clip.wav");
  let r: Response;
  let reply: (RecogniseReply & { message?: string; retryAfter?: number }) | null;
  try {
    r = await fetch("/api/reconocer", { method: "POST", body, signal });
    reply = await r.json().catch(() => null);
  } catch {
    signal?.throwIfAborted();
    throw new RecogniseError("failed", "No hay conexión. Inténtalo otra vez.");
  }
  signal?.throwIfAborted();
  if (!r.ok || !reply) {
    const reason = r.status === 503 ? "off" : r.status === 401 ? "session" : r.status === 429 ? "limit" : "failed";
    throw new RecogniseError(reason, reply?.message ?? FAILED, reply?.retryAfter ?? null);
  }
  if (reply.kind !== "match") return null;
  const now = reply.song.at + (performance.now() - heard) / 1000;
  const { length } = reply.song;
  return { ...reply.song, at: length ? Math.min(now, length) : now };
}

/** unos segundos del micro, en el formato que sepa grabar este navegador */
function record(stream: MediaStream, signal?: AbortSignal): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const tracks = stream.getAudioTracks().filter((t) => t.readyState === "live");
    if (tracks.length === 0) return reject(new RecogniseError("failed", "El micro se ha cerrado."));
    // sus pistas en otro stream: pararlo no toca el de quien llama
    const recorder = new MediaRecorder(new MediaStream(tracks), { audioBitsPerSecond: 128_000 });
    const parts: Blob[] = [];
    const stop = () => recorder.state !== "inactive" && recorder.stop();
    const timer = setTimeout(stop, CLIP_SECONDS * 1000);
    const done = (then: () => void) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", stop);
      then();
    };
    signal?.addEventListener("abort", stop);
    recorder.ondataavailable = (e) => e.data.size > 0 && parts.push(e.data);
    recorder.onerror = () => done(() => reject(new RecogniseError("failed", FAILED)));
    recorder.onstop = () => done(() => resolve(new Blob(parts, { type: recorder.mimeType })));
    recorder.start();
  });
}

/**
 * Lo grabado, en WAV mono; null si es un silencio.
 *
 * Chrome graba webm, Safari mp4 y Firefox ogg, y no todos llegan como audio al
 * otro lado. El propio navegador sabe abrir lo que graba: así sale siempre lo
 * mismo, y el servidor solo acepta una cosa.
 */
async function toWav(clip: Blob): Promise<Blob | null> {
  const ctx = new OfflineAudioContext(1, 1, CLIP_RATE);
  const sound = await ctx.decodeAudioData(await clip.arrayBuffer());
  const mono = sound.getChannelData(0).slice(0, CLIP_RATE * 12);
  for (let c = 1; c < sound.numberOfChannels; c++) {
    const other = sound.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] += (other[i] - mono[i]) / (c + 1);
  }
  let power = 0;
  for (const s of mono) power += s * s;
  if (10 * Math.log10(power / mono.length + 1e-12) < SILENCE_DB) return null;
  return new Blob([wavOf(mono, sound.sampleRate)], { type: "audio/wav" });
}

/** muestras de -1 a 1 en un WAV mono de 16 bits */
export function wavOf(samples: Float32Array, rate: number): ArrayBuffer {
  const bytes = samples.length * 2;
  const view = new DataView(new ArrayBuffer(44 + bytes));
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + bytes, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, bytes, true);
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true));
  return view.buffer as ArrayBuffer;
}
