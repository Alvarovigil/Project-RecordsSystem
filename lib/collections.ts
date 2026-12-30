import { DEMO_LISTS, DEMO_WISHLIST } from "@/lib/demo";
import type { ShallowProfile } from "@/lib/data/types";

export type SortMode =
  | "custom"
  | "added"
  | "year"
  | "artistAZ"
  | "artistZA"
  | "titleAZ"
  | "titleZA";

export const SORT_LABELS: Record<SortMode, string> = {
  custom: "Personalizado",
  added: "Añadido",
  year: "Año",
  artistAZ: "Artista A–Z",
  artistZA: "Artista Z–A",
  titleAZ: "Álbum A–Z",
  titleZA: "Álbum Z–A",
};

/**
 * Lo mismo, para elegir: cinco criterios en vez de siete. Artista y Álbum
 * tienen dos sentidos y el segundo se alcanza volviendo a pulsar el primero;
 * lo que se guarda siguen siendo los siete de siempre.
 */
export const SORT_OPTIONS: {
  value: SortMode;
  label: string;
  way?: string;
  turned?: { value: SortMode; way: string };
}[] = [
  { value: "custom", label: "Personalizado" },
  { value: "added", label: "Añadido" },
  { value: "year", label: "Año" },
  { value: "artistAZ", label: "Artista", way: "A–Z", turned: { value: "artistZA", way: "Z–A" } },
  { value: "titleAZ", label: "Álbum", way: "A–Z", turned: { value: "titleZA", way: "Z–A" } },
];

export type Collection = {
  id: string;
  name: string;
  vinylIds: string[];
  sortBy?: SortMode;
  /** what the list IS. Never infer this from the id: with an account the
   *  predefined lists are database uuids, not the local constants. */
  kind?: "collection" | "wishlist" | "custom";
  /** who can see it once you have an account; local-only lists keep it too */
  visibility?: "public" | "unlisted" | "private";
  /** somebody else's list that you have been invited to edit */
  sharedBy?: { id: string; username: string; displayName: string };
  /** tu colección, si la compartes: con quién (sin ti) */
  sharedWith?: ShallowProfile[];
};

const KEY = "vinilos.collections.v1";
const ACTIVE_KEY = "vinilos.activeCollection";

/**
 * El nombre de un rack, como mucho. La base no pone límite; este es el de la
 * interfaz, para que un pegado largo no rompa ni una fila ni una portada.
 */
export const RACK_NAME_MAX = 80;

export const DEFAULT_ID = "default";
export const WISHLIST_ID = "wishlist";
export const PRIMARY_IDS = [DEFAULT_ID, WISHLIST_ID] as const;

/**
 * A first-run shelf is the preview: the curated lists come along so that
 * someone arriving without an account lands in a collection with a point of
 * view, not in an empty grid. Filtered against the catalogue actually present,
 * so a trimmed data file can never seed a list pointing at nothing.
 */
const seedCollections = (allIds: string[]): Collection[] => {
  const have = new Set(allIds);
  const keep = (ids: string[]) => ids.filter((id) => have.has(id));
  return [
    { id: DEFAULT_ID, name: "Mi Colección", vinylIds: allIds, sortBy: "custom" },
    ...DEMO_LISTS.map((l) => ({
      id: l.id,
      name: l.name,
      vinylIds: keep(l.vinylIds),
      sortBy: "custom" as SortMode,
      kind: "custom" as const,
      visibility: "public" as const,
    })).filter((l) => l.vinylIds.length > 0),
    {
      id: WISHLIST_ID,
      name: "Lista de deseos",
      vinylIds: keep(DEMO_WISHLIST),
      sortBy: "custom",
    },
  ];
};

export function loadCollections(allIds: string[]): Collection[] {
  if (typeof window === "undefined") return seedCollections(allIds);
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Collection[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        // ensure the two primary lists always exist
        const out = [...parsed];
        if (!out.some((c) => c.id === DEFAULT_ID)) {
          out.unshift({ id: DEFAULT_ID, name: "Mi Colección", vinylIds: allIds, sortBy: "custom" });
        }
        if (!out.some((c) => c.id === WISHLIST_ID)) {
          out.push({ id: WISHLIST_ID, name: "Lista de deseos", vinylIds: [], sortBy: "custom" });
        }
        return out;
      }
    }
  } catch {}
  return seedCollections(allIds);
}

export function saveCollections(cols: Collection[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(cols));
}

export function loadActiveId(): string {
  if (typeof window === "undefined") return DEFAULT_ID;
  return localStorage.getItem(ACTIVE_KEY) || DEFAULT_ID;
}

export function saveActiveId(id: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(ACTIVE_KEY, id);
}

/**
 * "Mi Colección" is DERIVED, never stored: it is everything in your library
 * that isn't wished. A record saved into any custom list therefore shows up
 * here too, and taking it out of a list never makes it disappear from the
 * library. The wishlist is the exception — it lives on its own and a record
 * is either owned or wished, never both.
 */
export function resolveCollections(cols: Collection[], allVinylIds: string[]): Collection[] {
  const wished = new Set(cols.find((c) => c.id === WISHLIST_ID)?.vinylIds ?? []);
  const owned = allVinylIds.filter((id) => !wished.has(id));
  return cols.map((c) => (c.id === DEFAULT_ID ? { ...c, vinylIds: owned } : c));
}

/**
 * The two predefined lists, found by what they ARE.
 *
 * Never by id alone: signed in, the collection and the wishlist are database
 * uuids and only `kind` tells them apart; local-only they are the constants
 * and `kind` may be missing entirely. Both checks, always.
 */
export const findCollection = (cols: Collection[]) =>
  cols.find((c) => c.kind === "collection" || c.id === DEFAULT_ID);

export const findWishlist = (cols: Collection[]) =>
  cols.find((c) => c.kind === "wishlist" || c.id === WISHLIST_ID);

/** Wished, not owned — the state the "ya lo tengo" shortcut exists to end. */
export const isWished = (cols: Collection[], vinylId: string) =>
  Boolean(findWishlist(cols)?.vinylIds.includes(vinylId));

/** Neither of the two predefined lists can be deleted. */
export function isDeletable(id: string) {
  return id !== DEFAULT_ID && id !== WISHLIST_ID;
}

/**
 * El id de un rack nuevo hecho en este navegador.
 *
 * Antes era `col-${Date.now()}`: dos racks creados en el mismo milisegundo
 * (un doble toque, un duplicado) compartían id y uno pisaba al otro. Ahora es
 * aleatorio, con el prefijo `col-` de siempre, y el prefijo no es decoración:
 * `isRealId` (lib/data) decide por la forma de uuid pelado si un id es de la
 * base o del estante local, y un rack local sin prefijo se iría a buscar a
 * Supabase y no estaría. La base nunca ve estos ids: al crear cuenta,
 * lib/migrate crea los racks de nuevo y Postgres pone su propio uuid.
 */
export function newCollectionId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c && typeof c.randomUUID === "function") return `col-${c.randomUUID()}`;
  // sin randomUUID (contexto no seguro, navegador viejo): tiempo y azar juntos
  return `col-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function newCollection(name: string): Collection {
  return { id: newCollectionId(), name, vinylIds: [], sortBy: "custom" };
}

import type { Vinyl } from "./types";

export function sortedVinylIds(c: Collection, all: Vinyl[]): string[] {
  const items = c.vinylIds
    .map((id) => all.find((v) => v.id === id))
    .filter((v): v is Vinyl => !!v);
  const sortBy = c.sortBy ?? "custom";
  let out = items;
  if (sortBy === "added") {
    // most recently added first; vinylIds is the insertion order, so reverse it
    out = [...items].reverse();
  } else if (sortBy === "year") {
    out = [...items].sort((a, b) => (a.year || 0) - (b.year || 0));
  } else if (sortBy === "artistAZ") {
    out = [...items].sort((a, b) => a.artist.localeCompare(b.artist));
  } else if (sortBy === "artistZA") {
    out = [...items].sort((a, b) => b.artist.localeCompare(a.artist));
  } else if (sortBy === "titleAZ") {
    out = [...items].sort((a, b) => a.title.localeCompare(b.title));
  } else if (sortBy === "titleZA") {
    out = [...items].sort((a, b) => b.title.localeCompare(a.title));
  }
  return out.map((v) => v.id);
}
