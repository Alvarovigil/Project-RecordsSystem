import { artistSlug } from "@/lib/artist";
import { albumKey, keyOf, type StartItem } from "./plan";

/** el mismo álbum una sola vez, sea la edición que sea */
export const unique = (items: StartItem[]) => {
  const seen = new Set<string>();
  return items.filter((r) => {
    const k = albumKey(r);
    return !seen.has(k) && seen.add(k);
  });
};

/** no son «otro disco suyo»: sencillos, recopilatorios y ediciones de fuera con dos títulos */
const ASIDE = /single|7"|compilation|unofficial|\bEP\b/i;

/** Hasta tres álbumes más de ese artista, y solo de ese: hay muchas Rosalías. */
export function moreOf(
  artist: string,
  rows: (StartItem & { format?: string[] })[],
  have: StartItem[],
  n = 3,
): StartItem[] {
  const mine = artistSlug(artist);
  const known = new Set(have.map(albumKey));
  return unique(
    rows
      .filter(
        (r) =>
          r.cover &&
          artistSlug(r.artist) === mine &&
          !r.title.includes("=") &&
          !(r.format ?? []).some((f) => ASIDE.test(f)) &&
          !known.has(albumKey(r)),
      )
      .map(({ format: _, ...r }) => r),
  ).slice(0, n);
}

/** los nuevos, justo detrás del que los trae */
export function withMore(all: StartItem[], after: StartItem, more: StartItem[]): StartItem[] {
  const known = new Set(all.map(albumKey));
  const at = all.findIndex((r) => keyOf(r) === keyOf(after)) + 1;
  return [...all.slice(0, at), ...more.filter((r) => !known.has(albumKey(r))), ...all.slice(at)];
}
