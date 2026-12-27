/**
 * Lo que alguien elige al llegar, y qué falta por guardar de ello.
 *
 * Aquí solo se decide; quien habla con el servidor es `save.ts`.
 */
export type StartItem = {
  /** en el catálogo */
  id: number;
  /** el álbum entero y no una de sus ediciones: se pide de otra manera */
  isMaster?: boolean;
  title: string;
  artist: string;
  cover: string | null;
  /** como se dice en la aplicación («Jazz») */
  genre: string;
};

export type Shelf = "own" | "wish";

export type Saves = {
  /** dónde tiene que acabar cada disco */
  want: Record<string, { item: StartItem; shelf: Shelf }>;
  saved: Record<string, { slug: string; shelf: Shelf }>;
  /** los que el servidor no admite (no son vinilo): no se insiste */
  dropped: string[];
  /** los tres favoritos, en orden; null si no se han elegido */
  picks: string[] | null;
  picksSaved: boolean;
};

export const NO_SAVES: Saves = { want: {}, saved: {}, dropped: [], picks: null, picksSaved: false };

export const keyOf = (i: Pick<StartItem, "id" | "isMaster">) => `${i.isMaster ? "m" : "r"}${i.id}`;

/** la clave de un disco que ya estaba en la colección antes de empezar */
export const HAD = "had:";

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/** el mismo álbum, sea la edición que sea */
export const albumKey = (r: { title: string; artist: string }) => `${norm(r.artist)}·${norm(r.title)}`;

/** Lo elegido de verdad: sustituye a lo anterior, y lo que ya no está se quita. */
export function wanting(s: Saves, own: StartItem[], wish: StartItem[]): Saves {
  const want: Saves["want"] = {};
  for (const item of wish) want[keyOf(item)] = { item, shelf: "wish" };
  // si está en los dos lados, se tiene
  for (const item of own) want[keyOf(item)] = { item, shelf: "own" };
  return { ...s, want };
}

export type Task =
  | { kind: "add"; key: string; item: StartItem; shelf: Shelf; /** ya guardado en la otra */ slug?: string }
  | { kind: "remove"; key: string; slug: string; shelf: Shelf }
  | { kind: "picks"; slugs: string[] };

/** Lo siguiente que hay que hacer, o null si está todo. */
export function nextTask(s: Saves): Task | null {
  for (const [key, w] of Object.entries(s.want)) {
    const got = s.saved[key];
    if (got?.shelf === w.shelf || s.dropped.includes(key)) continue;
    return { kind: "add", key, item: w.item, shelf: w.shelf, slug: got?.slug };
  }
  for (const [key, got] of Object.entries(s.saved))
    if (!s.want[key]) return { kind: "remove", key, slug: got.slug, shelf: got.shelf };
  if (s.picks && !s.picksSaved) {
    const slugs = s.picks.flatMap((k) =>
      // los que ya estaban en la colección no pasan por la cola
      k.startsWith(HAD) ? [k.slice(HAD.length)] : s.saved[k]?.shelf === "own" ? [s.saved[k].slug] : [],
    );
    if (slugs.length) return { kind: "picks", slugs };
  }
  return null;
}

/** cuántos van y cuántos son, para poder decirlo */
export function progress(s: Saves) {
  const keys = Object.keys(s.want).filter((k) => !s.dropped.includes(k));
  return { total: keys.length, done: keys.filter((k) => s.saved[k]?.shelf === s.want[k].shelf).length };
}

/** Hasta tres no hay nada que elegir: son esos. */
export const picksFor = (keys: string[], chosen: string[]) => {
  return keys.length <= 3 ? keys : chosen.filter((k) => keys.includes(k));
};

const list = (words: string[]) =>
  words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} y ${words[words.length - 1]}`;

/** Frases para quien no sabe qué poner de sí: solo con lo que ha elegido. */
export function lineIdeas(tastes: string[], own: StartItem[], wish: StartItem[]): string[] {
  const out: string[] = [];
  if (tastes.length) out.push(`Sobre todo, ${list(tastes.slice(0, 3))}.`);
  const artists = [...new Set(own.map((i) => i.artist))].filter((a) => a && !/^vario(u)?s$/i.test(a));
  if (artists.length > 1) out.push(`Entre ${artists[0]} y ${artists[1]}.`);
  if (wish.length) out.push(`Buscando ${wish[0].title} en vinilo.`);
  out.push("Aquí van mis discos.");
  return out;
}
