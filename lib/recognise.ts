/**
 * Qué canción suena, a partir de unos segundos de micro.
 *
 * Recibe un micro que ya está abierto (`openMicrophone()` en lib/platform) y no
 * lo cierra: es de quien lo abrió. Graba unos segundos, los manda a
 * `/api/reconocer` y no guarda nada.
 *
 * Hay un tope al mes entre todos y otro por persona y día: se llama cuando
 * alguien lo pide, no en bucle.
 */

export type Song = {
  title: string;
  artist: string;
  /** uno tuyo donde sale, o el original; vacío si no se sabe */
  album: string;
  /**
   * Por qué segundo de la canción iba al empezar a grabar; null si no se sabe.
   * El buscador publicado no lo sabe y dice siempre 0: solo vale en «Sonando».
   */
  at: number | null;
  /** lo que dura, en segundos, si se sabe */
  length: number | null;
  /** la del disco original, lista para un <img>; null si no la hay */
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
const OFFLINE = "No hay conexión. Inténtalo otra vez.";

/** Dónde puede preguntar ahora mismo quien usa la app. Si no se sabe, en ningún sitio. */
export async function whereToAsk(): Promise<{ search: boolean; sonando: boolean }> {
  try {
    const r = await fetch("/api/reconocer", { cache: "no-store" });
    const reply = r.ok ? await r.json() : null;
    return { search: reply?.on === true, sonando: reply?.sonando === true };
  } catch {
    return { search: false, sonando: false };
  }
}
/** ¿Está disponible en el buscador? */
export const recogniseAvailable = async () => (await whereToAsk()).search;

/** la primera escucha: con diez basta si se oye limpio */
export const CLIP_SECONDS = 12;
/** y si con eso no sale, se manda todo lo oído hasta aquí */
export const LONG_SECONDS = 30;
const MORE_AT_LEAST = 8;
/** de sobra para reconocer una canción: los treinta segundos son 1,3 MB */
export const CLIP_RATE = 22_050;
/** por debajo de esto no hay música: no se gasta una consulta en un silencio */
const SILENCE_DB = -60;

/**
 * - `again`: a la primera no ha salido; se sigue escuchando hasta `LONG_SECONDS`
 * - `asking`: ya no hace falta el micro; solo queda la respuesta
 */
export type Step = "again" | "asking";

/**
 * La canción que suena, o null si no se reconoce (o no suena nada). Falla con
 * `RecogniseError`, o con `AbortError` si se cancela con `signal`.
 *
 * Con `onStep`, si a los doce segundos no sale, sigue escuchando y prueba con
 * treinta: hay que dejar el micro abierto hasta `asking` o hasta que conteste.
 * Sin él, una sola escucha de doce segundos.
 *
 * Con `from: "sonando"` lleva su propia cuenta, y siempre es una sola escucha.
 */
export async function recognise(
  stream: MediaStream,
  { signal, onStep, from }: { signal?: AbortSignal } & ({ onStep?: (step: Step) => void; from?: undefined } | { onStep?: undefined; from: "sonando" }) = {},
): Promise<Song | null> {
  signal?.throwIfAborted();
  const enough = new AbortController();
  const stop = () => enough.abort();
  signal?.addEventListener("abort", stop);
  // la segunda empieza al acabar la primera, sin esperar a nada: los dos trozos
  // se mandan juntos, y lo que falte en medio estorba a quien reconoce
  let rest: Promise<Float32Array> | null = null;
  const goOn = () => {
    rest = listen(stream, LONG_SECONDS - CLIP_SECONDS, enough.signal);
    rest.catch(() => {});
  };
  /** a la primera: ha dicho que no la conoce, o por qué no ha contestado */
  let unknown = false;
  let failure: RecogniseError | null = null;
  try {
    const first = await listen(stream, CLIP_SECONDS, signal, onStep && goOn);
    signal?.throwIfAborted();
    if (!onStep) return await ask(first, signal, from);
    try {
      const song = await ask(first, signal);
      if (song) return song;
      unknown = true;
    } catch (e) {
      // un atasco del que reconoce se arregla preguntando otra vez; lo demás, no
      if (!(e instanceof RecogniseError && e.reason === "failed" && e.message !== OFFLINE)) throw e;
      failure = e;
    }
    onStep("again");
    const more = (await rest) ?? new Float32Array();
    signal?.throwIfAborted();
    // han soltado el micro antes de tiempo: casi lo mismo otra vez no dice nada nuevo
    if (more.length < CLIP_RATE * MORE_AT_LEAST) {
      if (failure) throw failure;
      return null;
    }
    onStep("asking");
    const all = new Float32Array(first.length + more.length);
    all.set(first);
    all.set(more, first.length);
    return await ask(all, signal);
  } catch (e) {
    signal?.throwIfAborted();
    // si lo que falla es la segunda, vale lo que dijo la primera
    if (unknown && e instanceof RecogniseError) return null;
    throw e;
  } finally {
    signal?.removeEventListener("abort", stop);
    stop();
  }
}

/** pregunta por un trozo; null si no la conoce o si es un silencio */
async function ask(samples: Float32Array, signal?: AbortSignal, from?: "sonando"): Promise<Song | null> {
  let power = 0;
  for (const s of samples) power += s * s;
  if (10 * Math.log10(power / samples.length + 1e-12) < SILENCE_DB) return null;

  const body = new FormData();
  body.append("file", new Blob([wavOf(samples, CLIP_RATE)], { type: "audio/wav" }), "clip.wav");
  let r: Response;
  let reply: (RecogniseReply & { message?: string; retryAfter?: number }) | null;
  try {
    r = await fetch(`/api/reconocer${from ? `?desde=${from}` : ""}`, { method: "POST", body, signal });
    reply = await r.json().catch(() => null);
  } catch {
    signal?.throwIfAborted();
    throw new RecogniseError("failed", OFFLINE);
  }
  signal?.throwIfAborted();
  if (!r.ok || !reply) {
    const reason = r.status === 503 ? "off" : r.status === 401 ? "session" : r.status === 429 ? "limit" : "failed";
    throw new RecogniseError(reason, reply?.message ?? FAILED, reply?.retryAfter ?? null);
  }
  return reply.kind === "match" ? reply.song : null;
}

/**
 * Unos segundos del micro, en muestras mono.
 *
 * Chrome graba webm, Safari mp4 y Firefox ogg. El propio navegador sabe abrir lo
 * que graba: así sale siempre lo mismo, y el servidor solo acepta una cosa.
 * `recorded` avisa en cuanto deja de grabar, antes de abrirlo.
 */
async function listen(
  stream: MediaStream,
  seconds: number,
  signal?: AbortSignal,
  recorded?: () => void,
): Promise<Float32Array> {
  try {
    const clip = await record(stream, seconds, signal);
    if (signal?.aborted) return new Float32Array();
    recorded?.();
    const ctx = new OfflineAudioContext(1, 1, CLIP_RATE);
    const sound = await ctx.decodeAudioData(await clip.arrayBuffer());
    const mono = sound.getChannelData(0).slice(0, CLIP_RATE * seconds);
    for (let c = 1; c < sound.numberOfChannels; c++) {
      const other = sound.getChannelData(c);
      for (let i = 0; i < mono.length; i++) mono[i] += (other[i] - mono[i]) / (c + 1);
    }
    return mono;
  } catch (e) {
    signal?.throwIfAborted();
    throw e instanceof RecogniseError ? e : new RecogniseError("failed", FAILED);
  }
}

/** lo que suena por el micro, en el formato que sepa grabar este navegador */
function record(stream: MediaStream, seconds: number, signal?: AbortSignal): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const tracks = stream.getAudioTracks().filter((t) => t.readyState === "live");
    if (tracks.length === 0) return reject(new RecogniseError("failed", "El micro se ha cerrado."));
    // sus pistas en otro stream: pararlo no toca el de quien llama
    const recorder = new MediaRecorder(new MediaStream(tracks), { audioBitsPerSecond: 128_000 });
    const parts: Blob[] = [];
    const stop = () => recorder.state !== "inactive" && recorder.stop();
    const timer = setTimeout(stop, seconds * 1000);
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
