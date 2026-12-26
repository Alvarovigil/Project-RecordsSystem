import { isLiveRecord, type Album } from "@/lib/original-album";
import { cleanHeard, type Heard } from "@/lib/recognise-server";
import { throughOurCover } from "@/lib/cover";
import { seconds } from "@/lib/track-sound";

/**
 * El otro servicio que reconoce canciones. Solo servidor.
 *
 * Su prueba gratis no es para producción, así que en desarrollo basta la clave,
 * y publicado hace falta además AUDD_PAID_PLAN=1: se pone al contratar el plan,
 * y entonces va en lugar del de `recognise-server` y se enciende «Sonando».
 */
export type Audd = { token: string; trial: boolean };

export function auddOn(env: Record<string, string | undefined> = process.env): Audd | null {
  const token = env.AUDD_API_TOKEN?.trim();
  if (!token) return null;
  if (env.NODE_ENV === "development" && !env.VERCEL) return { token, trial: true };
  return env.AUDD_PAID_PLAN === "1" ? { token, trial: false } : null;
}

/** de lo que reciba, solo escucha el principio */
const LISTENS = 12;
/** lo normal son dos segundos, pero alguna ha tardado casi treinta */
const PATIENCE = 22_000;

type Loose = Record<string, any>;
const text = (s: unknown) => (typeof s === "string" ? s.trim() : "");

/**
 * La canción, o null si no la conoce; `long`, los segundos que se han mandado.
 * Lanza si es un error, y el mensaje es solo su número: el suyo repite lo que se
 * le ha mandado, clave incluida.
 */
export function readAudd(reply: unknown, long: number): Heard | null {
  const r = reply as Loose | null;
  // 300: no ha podido sacar nada del sonido (casi silencio, solo ruido). Es un no
  if (r?.error?.error_code === 300) return null;
  if (r?.status !== "success") throw new Error(`código ${Number(r?.error?.error_code) || "desconocido"}`);
  const hit = r.result as Loose | null;
  const heard = cleanHeard(text(hit?.title), text(hit?.artist));
  if (!hit || !heard) return null;
  const { apple_music: apple, spotify } = hit;
  const ms = Number(apple?.durationInMillis || spotify?.duration_ms);
  // dice por dónde iba al ACABAR lo que ha escuchado (medido: con seis segundos
  // más del mismo trozo, seis más); aquí, por dónde iba al empezar
  const end = /^\d+(:\d\d)+$/.test(text(hit.timecode)) ? seconds(text(hit.timecode)) : null;
  return {
    ...heard,
    sure: 0, // no lo dice
    at: end === null ? null : Math.max(0, Math.round(end - Math.min(long, LISTENS))),
    length: ms > 0 ? Math.round(ms / 1000) : null,
    isrc: text(apple?.isrc) || text(spotify?.external_ids?.isrc) || null,
    live: liveOf(text(hit.album), apple),
  };
}

/** un directo es ese disco y no el de estudio; su portada, solo si es la suya */
function liveOf(album: string, apple: Loose | undefined): Album | null {
  if (!isLiveRecord(album)) return null;
  const art = text(apple?.albumName) === album ? text(apple?.artwork?.url).replace("{w}x{h}", "600x600") : "";
  return { album, cover: throughOurCover(art) ?? null };
}

export async function identifyAudd(clip: ArrayBuffer, long: number, token: string): Promise<Heard | null> {
  const body = new FormData();
  body.append("api_token", token);
  body.append("return", "apple_music,spotify"); // lo que dura
  body.append("file", new Blob([clip], { type: "audio/wav" }), "clip.wav");
  const r = await fetch("https://api.audd.io/", {
    method: "POST",
    body,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(PATIENCE),
  });
  return readAudd(await r.json().catch(() => null), long);
}
