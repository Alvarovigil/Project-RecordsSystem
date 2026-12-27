import type { Vinyl } from "@/lib/types";
import type { ListWithRecord, ShallowProfile } from "@/lib/data/types";
import { artistSlug } from "@/lib/artist";

/**
 * Los hilos que salen de un disco: quién lo tiene, en qué racks está y qué
 * otros discos viven con él.
 *
 * Se cuentan por álbum y no por edición. En el catálogo cada prensado es un
 * disco distinto, así que dos personas con el mismo álbum en ediciones
 * diferentes no se encontraban nunca, que es justo lo contrario de lo que se
 * busca aquí.
 */

/** el disco del que se tira: basta con su nombre, tenga o no sitio en el catálogo */
export type ThreadSource = Pick<Vinyl, "title" | "artist">;

/** un rack que lo tiene, con lo último que ha entrado en él */
export type HeldRack = ListWithRecord & { records: Vinyl[] };

export type RecordThreads = {
  /** de quién son esos racks, cada persona una vez */
  people: ShallowProfile[];
  racks: HeldRack[];
};

export const NO_THREADS: RecordThreads = { people: [], racks: [] };

/** el mismo álbum, sea cual sea su edición */
export function albumKey(v: ThreadSource): string {
  // un título sin una sola letra latina se queda como está: si no, todos serían el mismo
  return `${artistSlug(v.artist)}|${v.title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()}`;
}

/**
 * Lo que la tarjeta necesita, a partir de las listas que tienen el disco.
 *
 * Delante, lo de la gente que sigues; después, los racks hechos a mano antes
 * que las colecciones enteras: que dos discos estén en la misma selección dice
 * mucho, y que estén en la misma colección de mil no dice casi nada.
 */
export function weave(
  source: ThreadSource,
  held: HeldRack[],
  follows: ReadonlySet<string>,
  me: string | null = null,
): RecordThreads {
  const own = albumKey(source);
  const seen = new Set<string>();
  const racks = held
    .filter((l) => l.ownerId !== me && l.kind !== "wishlist" && !seen.has(l.id) && seen.add(l.id))
    .sort(
      (a, b) =>
        Number(follows.has(b.ownerId)) - Number(follows.has(a.ownerId)) ||
        Number(a.kind === "collection") - Number(b.kind === "collection") ||
        b.saves * 3 + b.likes - (a.saves * 3 + a.likes) ||
        b.updatedAt.localeCompare(a.updatedAt),
    );
  const people = new Map<string, ShallowProfile>();
  for (const l of racks) if (!people.has(l.ownerId)) people.set(l.ownerId, l.owner);

  return {
    people: [...people.values()],
    racks,
  };
}
