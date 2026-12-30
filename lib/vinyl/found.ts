import { soon } from "@/lib/soon";
import type { DiscFacts } from "@/lib/types";
import type { LabelPhoto } from "./label";
import { apartInPhotos, discInPhoto, discsOf, listed, lookFromPhoto, PLAIN, supposed, UNKNOWN, type OneDisc } from "./pressing";

/**
 * Qué disco sale de una ficha y sus fotos.
 *
 * Es la misma cuenta en el servidor, que la hace una vez y la guarda para todos,
 * y en el navegador, que la repite si el servidor no ha podido. Lo único que
 * cambia es cómo se leen los puntos de una foto, y por eso `look` viene de fuera.
 */

/** una foto del catálogo, y dónde está la galleta dentro de ella */
export type LabelShot = {
  src: string;
  at: LabelPhoto;
  /** si `src` es solo el recorte de la galleta, la foto de la que sale: para verla en grande */
  whole?: LabelShot;
};

/** los discos de una edición, listos para dibujar */
export type Disc = {
  /** uno por cada disco distinto */
  discs: OneDisc[];
  facts: DiscFacts;
  /** la galleta de cada uno, en el mismo orden; `null` si no se sabe cuál es */
  labels: (LabelShot | null)[];
  /** se sabe que son discos distintos: los apuntan uno a uno o se ven en las fotos */
  apart?: boolean;
  /** alguna foto no ha llegado: vale para ahora, pero no para toda la visita */
  partial?: boolean;
};

/** lo que se guarda y viaja: el disco sin su ficha, que va aparte. `null`: no es un vinilo que se pueda dibujar */
export type Dressed = Pick<Disc, "discs" | "labels" | "apart"> | null;

/** los que caben en una petición de la estantería (app/api/vinyl/discs) */
export const DISCS_AT_ONCE = 60;

/** `null`: se ha mirado y no hay galleta. `undefined`: no ha llegado, o no a tiempo */
export type Looked = LabelPhoto | null | undefined;
export type Look = (thumb: string) => Promise<Looked>;

/** el detector está hecho a la miniatura del catálogo, de 150 puntos */
export const LOOK_AT = 150;
const BATCH = 4;
/** lo que se espera a una miniatura, con su lectura, y a todas las de un disco */
const LOOK_MS = 4_000;
const ALL_MS = 8_000;

/** cada foto se mira una vez; la que no ha llegado, otra vez */
export function remembered(lookOnce: Look): Look {
  const looked = new Map<string, Promise<Looked>>();
  return (thumb) => {
    let found = looked.get(thumb);
    if (!found) {
      found = soon(lookOnce(thumb), LOOK_MS, undefined);
      looked.set(thumb, found);
      void found.then((at) => at === undefined && looked.delete(thumb));
    }
    return found;
  };
}

/**
 * Las galletas que hay en las fotos, hasta que `enough` diga basta. Lo que solo
 * se reconoce como disco entero va aparte: de ahí se saca el color, y la galleta
 * si no hay otra.
 */
export async function shotsIn(
  photos: DiscFacts["photos"],
  look: Look,
  enough: (labels: LabelShot[], whole: LabelShot[]) => boolean,
) {
  const labels: LabelShot[] = [];
  const whole: LabelShot[] = [];
  let missed = false;
  const until = Date.now() + ALL_MS;
  for (let i = 0; i < photos.length && !enough(labels, whole); i += BATCH) {
    if (Date.now() >= until) {
      missed = true;
      break;
    }
    const some = photos.slice(i, i + BATCH);
    const read = await Promise.all(some.map((p) => look(p.thumb)));
    missed ||= read.includes(undefined);
    read.forEach((at, n) => at && (at.kind === "label" ? labels : whole).push({ src: some[n].full, at }));
  }
  return { labels, whole, missed: missed && !enough(labels, whole) };
}

/** el disco que sale de la ficha y sus fotos; `missed`, si faltó alguna que podía cambiarlo */
export async function drawn(facts: DiscFacts, look: Look): Promise<{ disc: Dressed; missed: boolean }> {
  // no es un vinilo, o lleva un dibujo impreso que no tenemos: mejor no inventarlo
  if (!facts.pressings?.length || facts.pressings[0].picture) return { disc: null, missed: false };
  let discs = discsOf(facts.pressings);
  const unsure = [PLAIN, UNKNOWN].includes(discs[0].look);
  /* Con discos distintos, la galleta de uno no vale para otro: cuentan las fotos
     en que se ve de qué color es el vinilo que la lleva y, si hay una galleta
     suelta por cara, el orden en que van. */
  if (discs.length > 1) {
    // si que sean distintos lo suponemos por la nota, mandan las fotos
    const guess = supposed(facts.pressings);
    const several = discs;
    const own = (whole: LabelShot[]) =>
      several.map((_, i) => whole.find((s) => s.at.vinyl && discInPhoto(several, s.at.vinyl) === i) ?? null);
    const verdict = (shots: LabelShot[]) => apartInPhotos(several, shots.flatMap((s) => (s.at.around ? [s.at.around] : [])));
    const { labels, whole, missed } = await shotsIn(
      facts.photos,
      look,
      (l, w) => own(w).every(Boolean) && (!guess || verdict([...l, ...w]) === true),
    );
    const apart = guess ? verdict([...labels, ...whole]) : listed(facts.pressings);
    if (apart !== false || !guess) {
      const sides = labels.length === several.length * 2 ? inOrder(facts, labels) : [];
      const dressed = several
        .map((disc, i) => ({ disc, label: own(whole)[i] ?? sides[i * 2] ?? null }))
        .filter((d) => d.disc.look !== UNKNOWN);
      if (!dressed.length) return { disc: null, missed };
      const disc = { discs: dressed.map((d) => d.disc), labels: dressed.map((d) => slim(d.label)), apart: apart === true };
      return { disc, missed };
    }
    // en cada disco se ven todos: es el mismo aspecto en todos ellos
    discs = discsOf(facts.pressings, false);
  }
  // con la galleta basta, salvo que falte el color y pueda verse en otra foto
  const { labels, whole, missed } = await shotsIn(facts.photos, look, (l, w) => l.length > 0 && (w.length > 0 || !unsure));
  const seen = whole.find((s) => s.at.vinyl)?.at.vinyl;
  if (unsure && seen) {
    const look = lookFromPhoto(seen);
    if (look !== PLAIN || discs[0].look === PLAIN) discs = [{ ...discs[0], look }];
  }
  // «de color», sin decir cuál ni verse en una foto
  discs = discs.filter((d) => d.look !== UNKNOWN);
  return { disc: discs.length ? { discs, labels: [slim(labels[0] ?? whole[0] ?? null)] } : null, missed };
}

/** como las puso quien las subió: la portada va la última en la lista, pero no en la ficha */
export function inOrder(facts: DiscFacts, shots: LabelShot[]): LabelShot[] {
  const place = (s: LabelShot) => facts.photos.find((p) => p.full === s.src)?.n ?? 0;
  return [...shots].sort((a, b) => place(a) - place(b));
}

/** los colores de alrededor solo sirven para decidir, y son casi todo lo que ocupa */
const slim = (shot: LabelShot | null): LabelShot | null => {
  if (!shot) return null;
  const { kind, x, y, r, score } = shot.at;
  return { src: shot.src, at: { kind, x, y, r, score } };
};

/* ---- la foto de la galleta, recortada ---- */

/** un pelo de aire alrededor: el borde de la galleta no puede quedar cortado */
const AIR = 1.02;
/** lo que mide el recorte de lado: la galleta de un disco pintado al máximo, y nada más */
export const LABEL_PX = 400;

export type LabelCut = { x: number; y: number; r: number };
const IN_PROXY = "/api/cover?url=";

/**
 * La misma galleta, pedida ya recortada (app/api/cover). El recorte es un
 * cuadrado con el agujero en el centro, así que dentro de él siempre está en el
 * mismo sitio. No se agranda: de una foto pequeña sale un recorte pequeño, y
 * quien decide si da para enseñarla sigue viendo su tamaño de verdad.
 */
export function cutLabel(shot: LabelShot): LabelShot {
  if (!shot.src.startsWith(IN_PROXY) || shot.whole) return shot;
  const { x, y, r } = shot.at;
  const cut = [x, y, r].map((v) => v.toFixed(4)).join(",");
  return { src: `${shot.src}&label=${cut}`, at: { ...shot.at, x: 0.5, y: 0.5, r: 0.5 / AIR }, whole: shot };
}

/** lo que pide `cutLabel`, comprobado; `null` si no es un recorte de los nuestros */
export function readCut(raw: string): LabelCut | null {
  if (!/^0\.\d{4},0\.\d{4},0\.\d{4}$/.test(raw)) return null;
  const [x, y, r] = raw.split(",").map(Number);
  // el detector no da centros lejos del medio ni galletas más pequeñas que un octavo
  return Math.abs(x - 0.5) <= 0.2 && Math.abs(y - 0.5) <= 0.2 && r >= 0.1 && r <= 0.6 ? { x, y, r } : null;
}

/** el cuadrado que hay que recortar en una foto de `w` por `h`; puede salirse de ella */
export function cutSquare({ x, y, r }: LabelCut, w: number, h: number) {
  const side = Math.max(1, Math.round(2 * r * AIR * Math.min(w, h)));
  return { left: Math.round(x * w - side / 2), top: Math.round(y * h - side / 2), side };
}

/** el disco completo, con la ficha y las galletas recortadas */
export const discOut = (disc: Dressed, facts: DiscFacts): Disc | null =>
  disc && { ...disc, facts, labels: disc.labels.map((l) => l && cutLabel(l)) };
