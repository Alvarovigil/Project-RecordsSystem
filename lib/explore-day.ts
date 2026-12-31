import { artistFromCatalogueTitle, artistSlug } from "@/lib/artist";
import {
  COUNTRY_SECTIONS,
  DECADE_SECTIONS,
  LABEL_SECTIONS,
  SOUND_SECTIONS,
  genreInWords,
  openSections,
  type CatalogueSection,
} from "@/lib/catalogue-sections";
import { bandOf, chance, pick, turnOf, type Candidate, type Mix } from "@/lib/explore-pick";
import { isOfficial } from "@/lib/official";
import { affinity, affinityOfAll, type Taste } from "@/lib/taste";
import { albumKey, type HeldRack } from "@/lib/threads";
import { TODAY_MIN } from "@/lib/today-rack";
import type { SuggestedProfile } from "@/lib/data/types";

/**
 * Lo que Explorar enseña hoy a una persona.
 *
 * Funciones puras: con los mismos datos, la misma persona y el mismo día sale
 * lo mismo. Cada parte tiene su turno, y están descolocados para que entre un
 * día y el siguiente nunca cambie toda la pantalla: los discos, el rack y el
 * sonido, a diario; lo demás, cada tres días y por separado.
 */
export type SectionsInput = {
  /** su id, o el mismo texto para todo el que entra sin cuenta */
  person: string;
  day: number;
  now: Date;
  /** solo de sus discos: así no hay que esperar a la comunidad para saberlo */
  taste: Taste;
  /** lo que ya salió en este turno, si se guarda (lib/explore-memory) */
  stay?: (slot: Slot, fresh: string[], there: (id: string) => boolean) => string[];
};
export type CommunityInput = {
  person: string;
  day: number;
  taste: Taste;
  /** racks hechos a propósito, de otros */
  racks: HeldRack[];
  /** colecciones de otros: no son racks, pero dicen qué discos tienen */
  collections: HeldRack[];
  people: SuggestedProfile[];
  /** lo que tiene o ya quiere, por id de disco */
  known: Set<string>;
  /** lo mismo por nombre: tener otra edición es tenerlo */
  knownNames: Set<string>;
  /** racks que ya ha guardado: bajan, no desaparecen */
  saved: Set<string>;
};

export type Slot = { name: string; turn: number };
export type SectionToday = CatalogueSection & { slot: Slot };
export type CommunityToday = {
  today: { slot: Slot; ids: string[] };
  /** los de la gente; los de Rackr Club van aparte, en `house` */
  racks: { slot: Slot; ids: string[] };
  /** los de Rackr Club, con uno de más por si el de hoy es suyo */
  house: { slot: Slot; ids: string[] };
  /** ids de disco; de qué rack sale cada uno, en `from` */
  finds: { slot: Slot; ids: string[]; from: Map<string, HeldRack> };
  people: { slot: Slot; ids: string[] };
};

const slotOf = (day: number, name: string, every: number, shift = 0): Slot => ({ name, turn: turnOf(day, every, shift) });
const optionsFor = (person: string, s: Slot, taste: Taste) => ({
  seed: `${person}|${s.name}`,
  turn: s.turn,
  confidence: taste.confidence,
});
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
/** Con pocos no se enseñan todos: los que quedan son lo que cambiará mañana. */
const someOf = (pool: number, share: number, min: number, max: number) =>
  clamp(Math.ceil(pool * share), Math.min(min, pool), max);
/** los que se enseñan de Rackr Club: dos filas de tres */
export const HOUSE_ROWS = 6;
/** con menos racks de la gente, su sección no sale: un título para uno solo no es una comunidad */
export const RACKS_MIN = 3;
/** Filas enteras de tres. Con menos de una, los que haya. */
export const wholeRows = <T,>(all: T[]): T[] =>
  all.length < 3 ? all : all.slice(0, Math.min(HOUSE_ROWS, all.length - (all.length % 3)));
/* Cada sección es una sola al día: con el reparto de siempre, a quien solo
   tiene jazz le tocaba rock demasiadas veces. */
const CLOSER: Mix = { near: 0.75, next: 0.2, far: 0.05 };
/** un año: volver a empezar la cuenta más a menudo podía repetir la de ayer */
const YEAR = 364;
/* Con pocos entre los que elegir, cambiar a diario era enseñar los mismos en
   otro orden; con más, se acelera solo. */
const rhythm = (pool: number, count: number) => (pool >= count * 3 ? 1 : pool >= count * 2 ? 2 : 3);
/** guardar pesa el triple que gustar, como en todo lo demás */
const liked = (l: { saves: number; likes: number }) => {
  const v = l.saves * 3 + l.likes;
  return v / (v + 3);
};

export function communityToday(input: CommunityInput): CommunityToday {
  const { person, day, taste, saved } = input;
  const slot = (name: string, every: number, shift = 0) => slotOf(day, name, every, shift);
  const options = (s: Slot) => optionsFor(person, s, taste);

  const rackOf = (l: HeldRack): Candidate<string> => {
    const less = saved.has(l.id) ? 0.4 : 1;
    return { id: l.id, item: l.id, affinity: less * affinityOfAll(taste, l.records), general: less * liked(l), owner: l.ownerId };
  };
  // cada uno en su sección; el de hoy y los discos salen de los dos
  const racks = input.racks.filter((l) => !isOfficial(l.ownerId)).map(rackOf);
  // se enseñan abiertos: sin cinco portadas, la tarjeta queda a medias
  const ours = input.racks
    .filter((l) => isOfficial(l.ownerId) && l.records.filter((r) => r.cover).length >= TODAY_MIN)
    .map(rackOf);

  const todaySlot = slot("rack-de-hoy", 1);
  const able = input.racks.filter((l) => l.itemCount >= TODAY_MIN && l.records.some((r) => r.cover)).map(rackOf);
  const today = pick(able, { ...options(todaySlot), count: 1 });

  const rackCount = someOf(racks.length, 0.6, 6, 12);
  const racksSlot = slot("racks", rhythm(racks.length, rackCount));
  const rackIds = pick(racks, { ...options(racksSlot), count: rackCount, max: { owner: 4 } });

  // descolocado de los de la gente, para que no cambien el mismo día
  const houseSlot = slot("casa", rhythm(ours.length, HOUSE_ROWS), 1);
  const house = pick(ours, { ...options(houseSlot), count: Math.min(HOUSE_ROWS + 1, ours.length) });

  const findsSlot = slot("discos", 1);
  const { candidates, from } = findCandidates(input, today[0]);
  const findCount = someOf(candidates.length, 0.34, 12, 24);
  const finds = pick(candidates, {
    ...options(findsSlot),
    count: findCount,
    max: { artist: 2, rack: 3, owner: Math.ceil(findCount / 3) },
  });

  // la base deja los empates en cualquier orden, y entonces cada aparato tendría el suyo
  const ranked = [...input.people].sort(
    (a, b) => b.shared - a.shared || b.mutuals - a.mutuals || b.followers - a.followers || (a.id < b.id ? -1 : 1),
  );
  const peopleCount = someOf(ranked.length, 0.6, 6, 12);
  // descolocada de los racks: no cambian el mismo día
  const peopleSlot = slot("gente", rhythm(ranked.length, peopleCount), 1);
  const most = Math.max(1, ...ranked.map((p) => p.shared));
  const people = pick(
    ranked.map((p, i) => ({
      id: p.id,
      item: p.id,
      // lo que compartís lo cuenta la base (people_for_me)
      affinity: p.shared > 0 ? 0.5 + (0.5 * p.shared) / most : p.mutuals > 0 ? 0.3 : 0,
      // sin nada que enseñar, detrás de los demás
      general: p.covers.length ? 1 - i / (2 * ranked.length) : -1,
    })),
    { ...options(peopleSlot), count: peopleCount },
  );

  return {
    today: { slot: todaySlot, ids: today },
    racks: { slot: racksSlot, ids: rackIds },
    house: { slot: houseSlot, ids: house },
    finds: { slot: findsSlot, ids: finds, from },
    people: { slot: peopleSlot, ids: people },
  };
}

/** Las cuatro secciones del catálogo de hoy. Cambian todas a diario y ninguna repite la de ayer. */
export function sectionsToday({ person, day, now, taste, stay }: SectionsInput): SectionToday[] {
  const one = (name: string, from: CatalogueSection[], more: { mix?: Mix; phase?: (turn: number) => number } = {}): SectionToday => {
    const s = slotOf(day, name, 1);
    const [chosen] = pick(
      from.map((x) => ({ id: x.id, item: x, affinity: sectionAffinity(taste, x), general: 0.5 })),
      { ...optionsFor(person, s, taste), count: 1, fresh: true, cycle: YEAR, ...more },
    );
    const [id] = stay?.(s, [chosen.id], (x) => from.some((f) => f.id === x)) ?? [chosen.id];
    const section = from.find((x) => x.id === id) ?? chosen;
    return { ...section, note: reasonFor(taste, section) ?? section.note, slot: s };
  };

  /* El sonido y la década van a contrapié: el día que a una le toca descubrir,
     a la otra le toca lo tuyo. Con unos veinte discos, siempre hay una. */
  const luck = (turn: number) => chance(`${person}|cercania|${turn}`);
  // bolsas que no se pisan: nunca salen dos secciones iguales a la vez
  return [
    one("sonido", SOUND_SECTIONS, { mix: CLOSER, phase: (t) => (luck(t) + 0.5) % 1 }),
    one("decada", DECADE_SECTIONS, { mix: CLOSER, phase: luck }),
    one("origen", [...LABEL_SECTIONS, ...COUNTRY_SECTIONS]),
    one("abierta", openSections(now)),
  ];
}

/** Los discos de otros que esta persona no tiene, cada uno una sola vez. */
function findCandidates({ racks, collections, taste, known, knownNames }: CommunityInput, today?: string) {
  const from = new Map<string, HeldRack>();
  const owners = new Map<string, Set<string>>();
  const facts = new Map<string, HeldRack["records"][number]>();
  const names = new Map<string, string>();
  // los de los racks primero: ahí alguien lo ha puesto por algo
  for (const list of [...racks, ...collections].sort(
    (a, b) => Number(a.kind === "collection") - Number(b.kind === "collection") || (a.id < b.id ? -1 : 1),
  ))
    for (const r of list.records) {
      const name = albumKey(r);
      if (known.has(r.id) || knownNames.has(name)) continue;
      // dos ediciones del mismo disco son el mismo hallazgo
      const id = names.get(name) ?? r.id;
      if (!facts.has(id)) {
        names.set(name, id);
        facts.set(id, r);
        from.set(id, list);
        owners.set(id, new Set());
      }
      owners.get(id)!.add(list.ownerId);
    }
  const most = Math.max(1, ...[...owners.values()].map((o) => o.size));
  let candidates = [...facts].map(([id, r]): Candidate<string> => ({
    id,
    item: id,
    affinity: affinity(taste, r),
    general: (0.6 * owners.get(id)!.size) / most + 0.4 * liked(from.get(id)!),
    artist: artistSlug(r.artist),
    owner: from.get(id)!.ownerId,
    rack: from.get(id)!.id,
  }));
  // las portadas del rack de hoy ya están justo encima
  const apart = candidates.filter((c) => c.rack !== today);
  if (apart.length >= 36) candidates = apart;
  return { candidates, from };
}

export function sectionAffinity(taste: Taste, s: CatalogueSection): number {
  if (s.country) return taste.country.get(s.country) ?? 0;
  // de todo un poco: ni de tu gusto ni de fuera
  if (s.kind === "rare" || s.kind === "wanted") return 0.3;
  const year = s.decade;
  const each = s.genres.length ? s.genres.map((genre) => affinity(taste, { genre, year })) : [affinity(taste, { year })];
  return Math.max(...each);
}

/** De lo tuyo a las claras: ni un país ni una lista de todo un poco lo son. */
export const isYours = (taste: Taste, s: CatalogueSection) =>
  (s.kind === "sound" || s.kind === "decade" || s.kind === "label") && bandOf(sectionAffinity(taste, s)) === "near";

/** discos de un género que hacen verdad la frase */
const ENOUGH = 3;
function reasonFor(taste: Taste, s: CatalogueSection): string | null {
  const genre = s.kind === "decade" ? s.genres[0] : null;
  return genre && (taste.owns.get(genre) ?? 0) >= ENOUGH ? `Porque tienes discos de ${genreInWords(genre)}.` : null;
}

/** los que caben en una fila del catálogo */
export const ROW = 12;
/** El disco por su nombre: ni la edición ni lo que diga entre paréntesis lo hacen otro. */
export const nameOf = (r: { artist: string; title: string }) =>
  albumKey({ artist: r.artist, title: r.title.replace(/\s*[([][^)\]]*[)\]]/g, "").trim() || r.title });

/**
 * Qué discos se ven ya, para que ninguno salga en dos secciones.
 *
 * Cada sección se pinta en cuanto contesta el catálogo, sin esperar a las
 * demás: el disco se lo queda la primera, y la otra pone el siguiente.
 */
export function onePlacePerRecord() {
  const places = new Map<string, Set<string>>();
  return {
    /** los de un sitio; volver a decirlos sustituye a los de antes */
    put: (place: string, names: string[]) => void places.set(place, new Set(names)),
    /** ¿se ve ya en otro de estos sitios? */
    elsewhere: (place: string, among: string[], name: string) =>
      among.some((p) => p !== place && !!places.get(p)?.has(name)),
  };
}

type Row = { id: number; title: string; year?: number; genre?: string; country?: string };

/**
 * Los doce discos de una sección del catálogo.
 *
 * La lista es la misma para todos y casi no cambia en meses; lo que cambia es
 * cuáles se enseñan. Sin los que ya tiene, uno por artista.
 */
export function rowsForToday<T extends Row>(
  rows: T[],
  { taste, person, section, has }: { taste: Taste; person: string; section: SectionToday; has: (r: T) => boolean },
): T[] {
  const left = rows.filter((r) => !has(r));
  const chosen = new Set(
    pick(
      left.map((r, i) => {
        const artist = artistFromCatalogueTitle(r.title) ?? r.title;
        return {
          id: String(r.id),
          item: r.id,
          affinity: affinity(taste, { artist, genre: r.genre, year: Number(r.year) || undefined }),
          general: 1 - i / left.length,
          artist: artist.toLowerCase(),
        };
      }),
      {
        count: ROW,
        // pesa menos que fuera: la sección promete «los más buscados»
        confidence: taste.confidence * 0.5,
        seed: `${person}|${section.id}`,
        turn: section.slot.turn,
        max: { artist: 1 },
        memory: false,
      },
    ),
  );
  // en el orden de la lista: los más buscados, delante
  return left.filter((r) => chosen.has(r.id));
}
