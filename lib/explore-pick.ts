/**
 * Elegir unos pocos de muchos, distintos cada cierto tiempo.
 *
 * Todo sale de una semilla (persona, sitio y turno): con los mismos datos, la
 * misma persona recibe lo mismo al recargar y en cualquier aparato, y al
 * cambiar el turno recibe otra cosa. No hay nada al azar de verdad.
 */

/** un número entre 0 y 1 que depende solo del texto */
export function chance(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** el turno de algo que cambia cada `every` días; `shift` lo descoloca de los demás */
export const turnOf = (day: number, every: number, shift = 0) => Math.floor((day + shift) / every);

export type Candidate<T> = {
  id: string;
  item: T;
  /** cuánto se parece a su gusto, de 0 a 1 */
  affinity: number;
  /** cuánto vale para cualquiera (guardados, demanda…), de 0 a 1 */
  general: number;
  artist?: string;
  owner?: string;
  rack?: string;
};

/** De cada cien: cercano a su gusto, vecino, y de fuera. */
export type Mix = { near: number; next: number; far: number };
export const MIX: Mix = { near: 0.6, next: 0.25, far: 0.15 };
type Band = keyof Mix | "any";
const NEAR = 0.5;
const NEXT = 0.22;
export const bandOf = (affinity: number): keyof Mix =>
  affinity >= NEAR ? "near" : affinity >= NEXT ? "next" : "far";

/** si de una clase no queda, de dónde se coge */
const ELSE: Record<Band, Band[]> = {
  near: ["near", "next", "any"],
  next: ["next", "near", "any"],
  far: ["far", "next", "any"],
  any: ["any"],
};

const GOLDEN = 0.6180339887;
/** cada cuántos turnos se empieza de nuevo la cuenta de lo ya enseñado */
const CYCLE = 28;
const LONGEST = 10;

export type PickOptions = {
  count: number;
  /** la del gusto: con 0 todo sale por lo general, con 1 todo por su gusto */
  confidence: number;
  seed: string;
  turn: number;
  /** cuántos como mucho de cada uno; se saltan antes que dejar un hueco */
  max?: { artist?: number; owner?: number; rack?: number };
  /** otro reparto que el de siempre */
  mix?: Mix;
  /** falso: no mirar lo que salió en los turnos de antes */
  memory?: boolean;
  /** cada cuántos turnos se olvida lo enseñado; por defecto, `CYCLE` */
  cycle?: number;
  /** lo del turno anterior no repite mientras haya otra cosa */
  fresh?: boolean;
  /** a qué clase le toca el primer sitio en cada turno, de 0 a 1 */
  phase?: (turn: number) => number;
};

/**
 * Lo enseñado hace poco baja, y vuelve a subir con los turnos.
 *
 * No hace falta apuntarlo: como todo sale de la semilla, los turnos anteriores
 * se vuelven a calcular. Si se leyera de cada aparato, el teléfono y el
 * ordenador enseñarían cosas distintas el mismo día.
 */
export function pick<T>(candidates: Candidate<T>[], o: PickOptions): T[] {
  if (candidates.length === 0 || o.count <= 0) return [];
  // por id: el orden en que lleguen no puede cambiar nada
  const all = [...candidates].sort((a, b) => (a.id < b.id ? -1 : 1));
  if (o.memory === false) return once(all, o, o.turn, null, 0).map((c) => c.item);

  // cuantos más haya para elegir, más tardan en volver
  const rest = Math.max(1, Math.min(LONGEST, Math.floor(all.length / o.count)));
  const shown = new Map<string, number>();
  const cycle = o.cycle ?? CYCLE;
  const start = Math.floor(o.turn / cycle) * cycle - LONGEST;
  let out: Candidate<T>[] = [];
  for (let t = start; t <= o.turn; t++) {
    out = once(all, o, t, shown, rest);
    for (const c of out) shown.set(c.id, t);
  }
  return out.map((c) => c.item);
}

function once<T>(
  all: Candidate<T>[],
  o: PickOptions,
  turn: number,
  shown: Map<string, number> | null,
  rest: number,
): Candidate<T>[] {
  const c = Math.min(1, Math.max(0, o.confidence));
  const key = `${o.seed}|${turn}`;
  const tired = (id: string) => {
    const last = shown?.get(id);
    return last === undefined || turn - last > rest ? 0 : 0.7 * (1 - (turn - last - 1) / rest);
  };
  const others = o.fresh ? all.filter((x) => shown?.get(x.id) !== turn - 1) : all;
  const ranked = (others.length >= o.count ? others : all)
    .map((x) => {
      const luck = chance(`${key}|${x.id}`) * 0.35 - tired(x.id);
      return { x, band: bandOf(x.affinity), own: c * x.affinity + (1 - c) * x.general + luck, any: x.general + luck };
    });
  const byOwn = [...ranked].sort((a, b) => b.own - a.own);
  const byAny = [...ranked].sort((a, b) => b.any - a.any);

  const taken = new Set<string>();
  const used = { artist: new Map<string, number>(), owner: new Map<string, number>(), rack: new Map<string, number>() };
  const fits = (x: Candidate<T>, strict: boolean) =>
    !taken.has(x.id) &&
    (["artist", "owner", "rack"] as const).every((k) => {
      const limit = o.max?.[k];
      // el artista no se salta nunca; la persona y el rack, antes que un hueco
      if (limit === undefined || x[k] === undefined || (!strict && k !== "artist")) return true;
      return (used[k].get(x[k]!) ?? 0) < limit;
    });
  const from = (band: Band, strict: boolean) =>
    band === "any"
      ? byAny.find((r) => fits(r.x, strict))?.x
      : byOwn.find((r) => r.band === band && fits(r.x, strict))?.x;

  const mix = o.mix ?? MIX;
  const phase = o.phase?.(turn) ?? chance(`${key}|reparto`);
  const out: Candidate<T>[] = [];
  for (let i = 0; i < o.count; i++) {
    /* A qué clase le toca este sitio. Los pasos de la razón áurea reparten las
       proporciones sin amontonarlas, y con un solo sitio (el rack de hoy) se
       cumplen a lo largo de los días. */
    const p = (phase + i * GOLDEN) % 1;
    const band: Band =
      p < c * mix.near ? "near" : p < c * (mix.near + mix.next) ? "next" : p < c ? "far" : "any";
    const next =
      ELSE[band].map((b) => from(b, true)).find(Boolean) ?? ELSE[band].map((b) => from(b, false)).find(Boolean);
    if (!next) break;
    taken.add(next.id);
    for (const k of ["artist", "owner", "rack"] as const)
      if (next[k] !== undefined) used[k].set(next[k]!, (used[k].get(next[k]!) ?? 0) + 1);
    out.push(next);
  }
  return out;
}
