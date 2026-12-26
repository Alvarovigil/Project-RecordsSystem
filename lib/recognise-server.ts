import { throughOurCover } from "@/lib/cover";
import type { Song } from "@/lib/recognise";
import { seconds } from "@/lib/track-sound";

/**
 * Lo que la ruta de reconocer necesita saber y no depende de la red: qué audio
 * se acepta y cómo se lee la respuesta. Solo servidor.
 */

/** doce segundos de lo que manda `recognise()` son medio mega */
export const MAX_BYTES = 1_300_000;
const MIN_SECONDS = 3;
const MAX_SECONDS = 12.5;

/**
 * ¿Es un WAV como los que hace `wavOf`? Se mira por dentro y no por el tipo que
 * diga traer: cada envío se paga, y a un tercero solo sale sonido.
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

/**
 * La respuesta del servicio, en la nuestra. Lanza si es un error, y el mensaje
 * es solo su número: lo demás puede llevar datos de la cuenta.
 */
export function readReply(reply: unknown): Song | null {
  const r = reply as Loose | null;
  // 300: no ha podido sacar nada del sonido (casi silencio, solo ruido). Es un no
  if (r?.error?.error_code === 300) return null;
  if (r?.status !== "success") throw new Error(`código ${Number(r?.error?.error_code) || "desconocido"}`);
  const hit: Loose | undefined = Array.isArray(r.result) ? r.result[0] : r.result;
  if (!hit || !text(hit.title) || !text(hit.artist)) return null;
  const { apple_music: apple, spotify } = hit;
  const ms = Number(apple?.durationInMillis || spotify?.duration_ms);
  const art = text(apple?.artwork?.url).replace("{w}", "600").replace("{h}", "600") || text(spotify?.album?.images?.[0]?.url);
  return {
    title: text(hit.title),
    artist: text(hit.artist),
    album: text(hit.album),
    at: seconds(text(hit.timecode)),
    length: ms > 0 ? Math.round(ms / 1000) : null,
    cover: throughOurCover(art) ?? null,
    isrc: text(apple?.isrc) || text(spotify?.external_ids?.isrc) || null,
  };
}

/** segundos hasta que empieza otro día en la base de datos (UTC) */
export const untilTomorrow = (now = Date.now()) => Math.ceil((864e5 - (now % 864e5)) / 1000);
