import { artistSlug, isNobody } from "@/lib/artist";

/**
 * El gusto de alguien, contado a partir de lo que ya ha hecho en Rackr.
 *
 * No se guarda ni sale del aparato: se calcula al abrir Explorar con los discos
 * que la app ya tiene delante. No hay estilos porque la ficha guardada no los
 * trae; hay género, artista, década, sello y país de la edición.
 */

/** lo que hace falta saber de un disco para compararlo */
export type Facts = {
  artist?: string;
  genre?: string;
  year?: number;
  label?: string;
  country?: string;
};

export type TasteSource = "owned" | "racked" | "wished" | "saved" | "followed";

/** Tenerlo pesa más que quererlo, y quererlo más que guardar un rack de otro. */
const WEIGHT: Record<TasteSource, number> = {
  owned: 1,
  // ya cuenta por estar en la colección: esto es el extra de haberlo elegido
  racked: 0.4,
  wished: 0.7,
  saved: 0.3,
  followed: 0.12,
};

export type TasteInput = {
  source: TasteSource;
  /** del que llegó primero al último */
  records: (Facts & { id: string })[];
};

export type Taste = {
  /** 0 = no se sabe nada; se acerca a 1 con los discos, sin escalones */
  confidence: number;
  /** cada cosa contra la que más hay: 1 es lo que más tiene */
  genre: Map<string, number>;
  decade: Map<number, number>;
  artist: Map<string, number>;
  label: Map<string, number>;
  country: Map<string, number>;
  /** discos que tiene de verdad por género: solo con esto se dice «porque tienes» */
  owns: Map<string, number>;
};

export const NO_TASTE: Taste = {
  confidence: 0,
  genre: new Map(),
  decade: new Map(),
  artist: new Map(),
  label: new Map(),
  country: new Map(),
  owns: new Map(),
};

/** discos con los que se llega a media confianza */
const HALF = 10;

export const decadeOf = (year: number | undefined) => (year ? Math.floor(year / 10) * 10 : null);
const artistOf = (name: string | undefined) => (name && !isNobody(name) ? artistSlug(name) : null);

/** Son sitios donde se fabrica para todos: no dicen nada de quien lo compra. */
const EVERYWHERE = /^(us|uk|unknown|worldwide|.*(europe|&|,).*)$/i;
const countryOf = (c: string | undefined) => (c && !EVERYWHERE.test(c) ? c : null);

export function buildTaste(inputs: TasteInput[]): Taste {
  const records = new Map<string, { facts: Facts; weight: number }>();
  const owns = new Map<string, number>();
  for (const { source, records: rs } of inputs)
    rs.forEach((r, i) => {
      // lo último que llegó pesa algo más: de 0,8 a 1,2
      const recent = rs.length > 1 ? 0.8 + (0.4 * i) / (rs.length - 1) : 1;
      const known = records.get(r.id);
      const weight = (known?.weight ?? 0) + WEIGHT[source] * recent;
      records.set(r.id, { facts: r, weight });
      if (source === "owned" && r.genre) owns.set(r.genre, (owns.get(r.genre) ?? 0) + 1);
    });

  const taste: Taste = {
    confidence: 0,
    genre: new Map(),
    decade: new Map(),
    artist: new Map(),
    label: new Map(),
    country: new Map(),
    owns,
  };
  const add = <K,>(m: Map<K, number>, k: K | null | undefined, w: number) => {
    if (k !== null && k !== undefined && k !== "") m.set(k, (m.get(k) ?? 0) + w);
  };
  /* El segundo disco de un artista cuenta la mitad, el tercero un tercio…:
     veinte del mismo suman como tres y medio, no como veinte. */
  const times = new Map<string, number>();
  let total = 0;
  for (const { facts, weight } of [...records.values()].sort((a, b) => b.weight - a.weight)) {
    const who = artistOf(facts.artist);
    const nth = who ? (times.get(who) ?? 0) + 1 : 1;
    if (who) times.set(who, nth);
    const w = weight / nth;
    total += w;
    add(taste.genre, facts.genre, w);
    add(taste.decade, decadeOf(facts.year), w);
    add(taste.artist, who, w);
    add(taste.label, facts.label, w);
    add(taste.country, countryOf(facts.country), w);
  }
  // el país se compara con todo lo que hay: tres discos de Japón entre cien
  // no hacen a nadie coleccionista de ediciones japonesas
  for (const [k, w] of taste.country) taste.country.set(k, Math.min(1, (w / total) * 4));
  for (const m of [taste.genre, taste.decade, taste.artist, taste.label] as Map<unknown, number>[]) {
    const top = Math.max(...m.values(), 0);
    for (const [k, w] of m) m.set(k, w / top);
  }
  taste.confidence = total / (total + HALF);
  return taste;
}

/** Los géneros que se tocan: a quien le gusta uno, el otro no le pilla lejos. */
const NEXT_TO: Record<string, string[]> = {
  Rock: ["Pop", "Blues", "Folk, World, & Country"],
  Pop: ["Rock", "Electronic", "Funk / Soul", "Latin"],
  Electronic: ["Hip Hop", "Pop", "Funk / Soul"],
  "Hip Hop": ["Funk / Soul", "Electronic", "Jazz"],
  Jazz: ["Funk / Soul", "Blues", "Latin", "Stage & Screen"],
  "Funk / Soul": ["Jazz", "Hip Hop", "Reggae", "Pop"],
  Latin: ["Jazz", "Pop", "Reggae"],
  Reggae: ["Funk / Soul", "Latin"],
  Blues: ["Rock", "Jazz"],
  Classical: ["Stage & Screen", "Jazz"],
  "Stage & Screen": ["Classical", "Jazz"],
  "Folk, World, & Country": ["Rock", "Blues"],
};

function genreAffinity(taste: Taste, genre: string): number {
  const near = (NEXT_TO[genre] ?? []).map((g) => (taste.genre.get(g) ?? 0) * 0.45);
  return Math.max(taste.genre.get(genre) ?? 0, ...near);
}

/**
 * Cuánto se parece algo a lo que le gusta a alguien, de 0 a 1.
 *
 * El género y la década dan la base; el artista, el sello y el país solo
 * suman. Lo que no se sabe de un disco no le resta: se mira con el resto.
 */
export function affinity(taste: Taste, f: Facts): number {
  const decade = decadeOf(f.year);
  let base = 0;
  let known = 0;
  if (f.genre) {
    base += 0.7 * genreAffinity(taste, f.genre);
    known += 0.7;
  }
  if (decade !== null) {
    base += 0.3 * (taste.decade.get(decade) ?? 0);
    known += 0.3;
  }
  const who = artistOf(f.artist);
  const extra =
    0.3 * ((who && taste.artist.get(who)) || 0) +
    0.1 * ((f.label && taste.label.get(f.label)) || 0) +
    0.4 * ((countryOf(f.country) && taste.country.get(f.country!)) || 0);
  return Math.min(1, (known ? base / known : 0) + extra);
}

/** El parecido de un rack entero: el de sus discos, de media. */
export const affinityOfAll = (taste: Taste, all: Facts[]) =>
  all.length ? all.reduce((sum, f) => sum + affinity(taste, f), 0) / all.length : 0;
