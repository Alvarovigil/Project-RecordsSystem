import type { Heard } from "@/lib/recognise-server";

/**
 * El otro servicio que reconoce canciones, en prueba: 300 consultas en 14 días
 * que no son para producción. Por eso solo existe en desarrollo y si hay clave;
 * publicado, la ruta usa siempre el de `recognise-server`. Solo servidor.
 */
export const auddToken = (env: Record<string, string | undefined> = process.env) =>
  (env.NODE_ENV === "development" && !env.VERCEL && env.AUDD_API_TOKEN?.trim()) || null;

type Loose = Record<string, any>;
const text = (s: unknown) => (typeof s === "string" ? s.trim() : "");

/**
 * La canción, o null si no la conoce. Lanza si es un error, y el mensaje es solo
 * su número: el suyo repite lo que se le ha mandado, clave incluida.
 */
export function readAudd(reply: unknown): Heard | null {
  const r = reply as Loose | null;
  // 300: no ha podido sacar nada del sonido (casi silencio, solo ruido). Es un no
  if (r?.error?.error_code === 300) return null;
  if (r?.status !== "success") throw new Error(`código ${Number(r?.error?.error_code) || "desconocido"}`);
  const title = text(r.result?.title);
  const artist = text(r.result?.artist);
  // no dice cómo de segura está
  return title && artist ? { title, artist, sure: 0 } : null;
}

/** De lo que reciba, solo escucha los doce primeros segundos. */
export async function identifyAudd(clip: ArrayBuffer, token: string): Promise<Heard | null> {
  const body = new FormData();
  body.append("api_token", token);
  body.append("file", new Blob([clip], { type: "audio/wav" }), "clip.wav");
  const r = await fetch("https://api.audd.io/", {
    method: "POST",
    body,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(18_000),
  });
  return readAudd(await r.json().catch(() => null));
}
