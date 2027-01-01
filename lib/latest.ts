import type { Vinyl } from "./types";

/**
 * Los discos, del que entró primero al último.
 *
 * El orden de entrada es el de la colección, donde lo nuevo se pone al final;
 * los racks llevan el suyo, y juntarlos uno detrás de otro no dice qué es
 * reciente. Lo que no está en la colección va delante: de eso no se sabe.
 */
export function byArrival(records: Vinyl[], collection: string[]): Vinyl[] {
  const at = new Map(collection.map((id, i) => [id, i]));
  return [...records].sort((a, b) => (at.get(a.id) ?? -1) - (at.get(b.id) ?? -1));
}
