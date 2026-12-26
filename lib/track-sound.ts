import type { Vinyl } from "@/lib/types";

/**
 * Una canción suelta, con la forma que entiende el reproductor.
 *
 * Suena como si fuera un disco: mismo reproductor, otra fuente. Su id lleva
 * dentro el del disco, para que la estantería, la cuadrícula y la barra sepan
 * de qué disco es lo que suena.
 */
export const trackSound = (v: Vinyl, index: number, title: string, previewUrl: string): Vinyl => ({
  ...v,
  id: `${v.id}#${index}`,
  title,
  album: v.album ?? v.title,
  previewUrl,
});

/** el disco al que pertenece lo que suena, sea entero o una de sus canciones */
export const recordIdOf = (id: string) => id.split("#")[0];

/** el título de una canción, para emparejarla con su fragmento */
export const songKey = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s*[([].*?[)\]]\s*/g, " ")
    .replace(/[^a-z0-9]/g, "");

/** «3:45» en segundos; 0 si no se sabe */
export const seconds = (d: string) => {
  const parts = d.trim().split(":").map(Number);
  return parts.length > 1 && parts.every((n) => Number.isFinite(n))
    ? parts.reduce((all, n) => all * 60 + n, 0)
    : 0;
};

/** «21 min»; null si a alguna canción le falta la duración: a medias, engaña */
export function minutesOf(durations: (string | undefined)[]): string | null {
  const all = durations.map((d) => seconds(d ?? ""));
  if (all.length === 0 || all.some((s) => s === 0)) return null;
  const min = Math.max(1, Math.round(all.reduce((a, b) => a + b, 0) / 60));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;
}
