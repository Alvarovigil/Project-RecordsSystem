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

export type ThreadPerson = {
  user: ShallowProfile;
  /** ya sigues a esta persona */
  followed: boolean;
  /** el rack en el que lo tiene, o nada si solo lo tiene en su colección */
  via: string | null;
  /** no lo tiene: lo está buscando */
  wants: boolean;
  /** lo último de ese rack: una persona aquí es, sobre todo, sus discos */
  records: Vinyl[];
};

export type Neighbour = {
  vinyl: Vinyl;
  /** en cuántos de esos racks está también */
  racks: number;
};

export type RecordThreads = {
  people: ThreadPerson[];
  racks: HeldRack[];
  together: Neighbour[];
};

export const NO_THREADS: RecordThreads = { people: [], racks: [], together: [] };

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
 * Lo que tres pestañas necesitan, a partir de las listas que tienen el disco.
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
  const others = held
    .filter((l) => l.ownerId !== me && !seen.has(l.id) && seen.add(l.id))
    .sort(
      (a, b) =>
        Number(follows.has(b.ownerId)) - Number(follows.has(a.ownerId)) ||
        Number(a.kind === "collection") - Number(b.kind === "collection") ||
        b.saves * 3 + b.likes - (a.saves * 3 + a.likes) ||
        b.updatedAt.localeCompare(a.updatedAt),
    );
  const racks = others.filter((l) => l.kind !== "wishlist");

  const people = new Map<string, ThreadPerson>();
  // los deseos al final: quien ya lo tiene no «lo busca»
  for (const l of [...racks, ...others.filter((x) => x.kind === "wishlist")]) {
    const known = people.get(l.ownerId);
    if (known) {
      continue;
    }
    people.set(l.ownerId, {
      user: l.owner,
      followed: follows.has(l.ownerId),
      via: l.kind === "custom" ? l.title : null,
      wants: l.kind === "wishlist",
      records: l.records,
    });
  }

  const near = new Map<string, Neighbour & { score: number }>();
  for (const l of racks) {
    const here = new Set<string>();
    for (const v of l.records) {
      const key = albumKey(v);
      if (key === own || here.has(key)) continue;
      here.add(key);
      const n = near.get(key) ?? { vinyl: v, racks: 0, score: 0 };
      n.racks += 1;
      n.score += l.kind === "collection" ? 1 : 3;
      near.set(key, n);
    }
  }

  return {
    people: [...people.values()].sort(
      (a, b) => Number(b.followed) - Number(a.followed) || Number(a.wants) - Number(b.wants),
    ),
    racks,
    together: [...near.values()]
      .sort((a, b) => b.score - a.score)
      .slice(0, 24)
      .map(({ vinyl, racks: n }) => ({ vinyl, racks: n })),
  };
}
