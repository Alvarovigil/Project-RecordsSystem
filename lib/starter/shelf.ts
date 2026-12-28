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

/** con menos gente que lo tenga, es fácil que no suene de nada */
const KNOWN = 2000;

/** Hasta tres álbumes conocidos más de ese artista, y solo de ese: hay muchas Rosalías. */
export function moreOf(
  artist: string,
  rows: (StartItem & { format?: string[]; have?: number })[],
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
          (r.have ?? 0) >= KNOWN &&
          artistSlug(r.artist) === mine &&
          !r.title.includes("=") &&
          !(r.format ?? []).some((f) => ASIDE.test(f)) &&
          !known.has(albumKey(r)),
      )
      .sort((a, b) => b.have! - a.have!)
      .map(({ format: _, have: __, ...r }) => r),
  ).slice(0, n);
}

/** los nuevos, justo detrás del que los trae */
export function withMore(all: StartItem[], after: StartItem, more: StartItem[]): StartItem[] {
  const known = new Set(all.map(albumKey));
  const at = all.findIndex((r) => keyOf(r) === keyOf(after)) + 1;
  return [...all.slice(0, at), ...more.filter((r) => !known.has(albumKey(r))), ...all.slice(at)];
}

/** un disco de la estantería que se llena, y si se está yendo */
export type Shelved = { item: StartItem; gone: boolean };

/**
 * Cada disco nuevo entra en medio y los demás se apartan a los dos lados. Los
 * que se quitan se marcan para que se vayan bajando, y nadie cambia de sitio.
 */
export function refill(shown: Shelved[], mine: StartItem[]): Shelved[] {
  const now = new Set(mine.map(keyOf));
  const there = new Set(shown.map((s) => keyOf(s.item)));
  const out = shown.map((s) => ({ item: s.item, gone: !now.has(keyOf(s.item)) }));
  for (const item of mine) if (!there.has(keyOf(item))) out.splice(Math.ceil(out.length / 2), 0, { item, gone: false });
  return out;
}

/** un sitio del dibujo de los gustos: el disco, y el gusto que lo ha traído */
export type Slot = { taste: string; item: StartItem };

/**
 * Los discos que se ven al elegir lo que se escucha.
 *
 * Se reparten entre los gustos elegidos, a partes iguales y con los que sobran
 * para los últimos. Al sumar uno entran los suyos, el más conocido en el centro;
 * al quitarlo se van solo los suyos. Quien sigue teniendo sitio no se mueve.
 */
export function mix(before: Slot[], tastes: string[], pile: (taste: string) => StartItem[], n = 7): Slot[] {
  const live = tastes.slice(-n).reverse();
  if (!live.length) return [];
  const due = new Map(live.map((t, i) => [t, Math.floor(n / live.length) + (i < n % live.length ? 1 : 0)]));
  const out: (Slot | null)[] = Array.from({ length: n }, (_, i) => {
    const s = before[i];
    const left = s ? (due.get(s.taste) ?? 0) : 0;
    if (!s || !left) return null;
    due.set(s.taste, left - 1);
    return s;
  });
  const used = new Set(out.flatMap((s) => (s ? [keyOf(s.item)] : [])));
  const next = (taste: string): Slot | null => {
    const item = pile(taste).find((r) => !used.has(keyOf(r)));
    if (!item || !due.get(taste)) return null;
    used.add(keyOf(item));
    due.set(taste, due.get(taste)! - 1);
    return { taste, item };
  };
  // el recién elegido, al centro; quien estaba ahí pasa a un sitio libre
  if (!before.some((s) => s.taste === live[0])) {
    const face = next(live[0]);
    const free = out.findIndex((s, i) => i > 0 && !s);
    if (face) {
      if (out[0] && free > 0) out[free] = out[0];
      out[0] = face;
    }
  }
  for (let i = 0; i < n; i++) {
    // por turnos: así los de un mismo gusto no caen todos juntos
    for (let k = 0; !out[i] && k < live.length; k++) out[i] = next(live[(i + k) % live.length]);
  }
  return out.filter((s) => s !== null);
}
