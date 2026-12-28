import { loadDisc } from "@/lib/specs-client";
import type { DiscFacts } from "@/lib/types";
import { readLabelPhoto, type LabelPhoto, type Pixels } from "./label";
import { apartInPhotos, discInPhoto, discsOf, listed, lookFromPhoto, PLAIN, supposed, UNKNOWN, type OneDisc } from "./pressing";

/** una foto del catálogo, y dónde está la galleta dentro de ella */
export type LabelShot = { src: string; at: LabelPhoto };

/** los discos de una edición, listos para dibujar */
export type Disc = {
  /** uno por cada disco distinto */
  discs: OneDisc[];
  facts: DiscFacts;
  /** la galleta de cada uno, en el mismo orden; `null` si no se sabe cuál es */
  labels: (LabelShot | null)[];
  /** se sabe que son discos distintos: los apuntan uno a uno o se ven en las fotos */
  apart?: boolean;
};

const BATCH = 4;

let worker: Worker | null | undefined;
let asked = 0;
const waiting = new Map<number, (found: LabelPhoto | null) => void>();

function read(pixels: Pixels): Promise<LabelPhoto | null> {
  if (worker === undefined)
    try {
      worker = new Worker(new URL("./label.worker.ts", import.meta.url));
      worker.onmessage = (e: MessageEvent<{ n: number; found: LabelPhoto | null }>) => {
        waiting.get(e.data.n)?.(e.data.found);
        waiting.delete(e.data.n);
      };
      worker.onerror = () => {
        worker = null;
        waiting.forEach((done) => done(null));
        waiting.clear();
      };
    } catch {
      worker = null;
    }
  if (!worker) return Promise.resolve(readLabelPhoto(pixels));
  const n = ++asked;
  return new Promise((done) => {
    waiting.set(n, done);
    worker!.postMessage({ n, pixels });
  });
}

const looked = new Map<string, Promise<LabelPhoto | null>>();
/** cada foto se mira una vez por visita */
function look(thumb: string): Promise<LabelPhoto | null> {
  let found = looked.get(thumb);
  if (!found) looked.set(thumb, (found = lookOnce(thumb)));
  return found;
}

async function lookOnce(thumb: string): Promise<LabelPhoto | null> {
  try {
    const img = new Image();
    // `probe`: son para mirarlas y tirarlas, no para el cajón de las portadas (sw.js)
    img.src = `${thumb}&probe=1`;
    await img.decode();
    // el detector está hecho a la miniatura del catálogo, de 150 puntos
    const k = Math.min(1, 150 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * k);
    canvas.height = Math.round(img.naturalHeight * k);
    const g = canvas.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    const { data, width, height } = g.getImageData(0, 0, canvas.width, canvas.height);
    return await read({ data, width, height });
  } catch {
    return null;
  }
}

/**
 * Las galletas que hay en las fotos, hasta que `enough` diga basta. Lo que solo
 * se reconoce como disco entero va aparte: de ahí se saca el color, y la galleta
 * si no hay otra.
 */
async function shotsIn(photos: DiscFacts["photos"], enough: (labels: LabelShot[], whole: LabelShot[]) => boolean) {
  const labels: LabelShot[] = [];
  const whole: LabelShot[] = [];
  for (let i = 0; i < photos.length && !enough(labels, whole); i += BATCH) {
    const some = photos.slice(i, i + BATCH);
    const read = await Promise.all(some.map((p) => look(p.thumb)));
    read.forEach((at, n) => at && (at.kind === "label" ? labels : whole).push({ src: some[n].full, at }));
  }
  return { labels, whole };
}

async function find(id: number, album: boolean): Promise<Disc | null> {
  const facts = await loadDisc(id, album);
  // no es un vinilo, o lleva un dibujo impreso que no tenemos: mejor no inventarlo
  if (!facts?.pressings?.length || facts.pressings[0].picture) return null;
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
    const { labels, whole } = await shotsIn(facts.photos, (l, w) => own(w).every(Boolean) && (!guess || verdict([...l, ...w]) === true));
    const apart = guess ? verdict([...labels, ...whole]) : listed(facts.pressings);
    if (apart !== false || !guess) {
      const sides = labels.length === several.length * 2 ? inOrder(facts, labels) : [];
      const dressed = several
        .map((disc, i) => ({ disc, label: own(whole)[i] ?? sides[i * 2] ?? null }))
        .filter((d) => d.disc.look !== UNKNOWN);
      if (!dressed.length) return null;
      return { discs: dressed.map((d) => d.disc), facts, labels: dressed.map((d) => d.label), apart: apart === true };
    }
    // en cada disco se ven todos: es el mismo aspecto en todos ellos
    discs = discsOf(facts.pressings, false);
  }
  // con la galleta basta, salvo que falte el color y pueda verse en otra foto
  const { labels, whole } = await shotsIn(facts.photos, (l, w) => l.length > 0 && (w.length > 0 || !unsure));
  const seen = whole.find((s) => s.at.vinyl)?.at.vinyl;
  if (unsure && seen) {
    const look = lookFromPhoto(seen);
    if (look !== PLAIN || discs[0].look === PLAIN) discs = [{ ...discs[0], look }];
  }
  // «de color», sin decir cuál ni verse en una foto
  discs = discs.filter((d) => d.look !== UNKNOWN);
  return discs.length ? { discs, facts, labels: [labels[0] ?? whole[0] ?? null] } : null;
}

/** todas las galletas que hay en las fotos: puede haber una por cara */
export async function labelsOf(id: number): Promise<LabelShot[]> {
  const facts = await loadDisc(id);
  if (!facts?.photos) return [];
  return inOrder(facts, (await shotsIn(facts.photos, () => false)).labels);
}

/** como las puso quien las subió: la portada va la última en la lista, pero no en la ficha */
function inOrder(facts: DiscFacts, shots: LabelShot[]): LabelShot[] {
  const place = (s: LabelShot) => facts.photos.find((p) => p.full === s.src)?.n ?? 0;
  return [...shots].sort((a, b) => place(a) - place(b));
}

const known = new Map<string, Promise<Disc | null>>();

export function discFor(id: number, album = false): Promise<Disc | null> {
  const key = `${id}${album}`;
  let disc = known.get(key);
  if (!disc) {
    disc = find(id, album);
    known.set(key, disc);
    // sin respuesta no se guarda: al volver a abrirlo se prueba otra vez
    void disc.then((d) => d ?? known.delete(key));
  }
  return disc;
}
