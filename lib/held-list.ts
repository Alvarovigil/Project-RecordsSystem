/** un disco que ya ha salido de la lista y al que se le deja acabar de irse */
export type Held<T> = { item: T; at: number };

/** la lista como se enseña: con los que se están yendo, cada uno en su sitio */
export function withHeld<T extends { id: string }>(list: readonly T[], held: readonly Held<T>[]): T[] {
  const out = [...list];
  for (const { item, at } of [...held].sort((a, b) => a.at - b.at)) {
    if (!out.some((v) => v.id === item.id)) out.splice(Math.min(at, out.length), 0, item);
  }
  return out;
}

/** uno ha terminado de irse: los de detrás suben un puesto */
export function dropHeld<T extends { id: string }>(held: readonly Held<T>[], id: string): Held<T>[] {
  const gone = held.find((h) => h.item.id === id);
  if (!gone) return [...held];
  return held.filter((h) => h !== gone).map((h) => (h.at > gone.at ? { ...h, at: h.at - 1 } : h));
}
