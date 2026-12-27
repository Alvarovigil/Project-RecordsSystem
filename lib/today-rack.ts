import type { ListWithRecord } from "@/lib/data/types";

/** con menos portadas, el rack de hoy no llena su sitio */
export const TODAY_MIN = 5;

/** el día en el calendario de quien mira, como un número que sube de uno en uno */
export const dayNumber = (d: Date) =>
  Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);

/**
 * El rack que abre Explorar hoy: uno distinto cada día, el mismo todo el día.
 *
 * Entre los que alguien ha montado a propósito, no colecciones enteras. El
 * orden es por id y no el de popularidad, que cambia con cada corazón y
 * cambiaría el rack a media tarde.
 */
export function todayRack(lists: ListWithRecord[], day: number): ListWithRecord | null {
  const able = lists
    .filter((l) => l.kind === "custom" && l.itemCount >= TODAY_MIN)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  return able.length ? able[day % able.length] : null;
}
