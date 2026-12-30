import { soon } from "@/lib/soon";
import { inksFrom, NEUTRAL } from "@/lib/visuals/color";
import type { RGB } from "@/lib/visuals/types";
import { askDisc, type Disc, type LabelShot } from "./find";
import type { LabelPhoto } from "./paper";

/** todo lo que hace falta para pintar un vinilo, ya bajado */
export type ReadyDisc = {
  disc: Disc;
  /** la galleta de cada uno; `null`, se compone con los colores de la portada */
  photos: (LabelPhoto | null)[];
};
export type ReadyAnswer = { disc: ReadyDisc | null } | { failed: true; wait?: number };

/** los últimos que se han visto: volver a uno no espera ni pide nada */
const KEPT = 40;
/** lo que se espera a una foto grande antes de seguir sin ella */
const PHOTO_MS = 5_000;

const kept = new Map<string, ReadyDisc>();
const asking = new Map<string, Promise<ReadyAnswer>>();
const inks = new Map<string, RGB[]>();

export const discKey = (id: number, album = false) => `${id}:${album}`;

/** guarda lo más reciente y suelta lo que hace más que no se mira */
function keep<T>(map: Map<string, T>, key: string, value: T) {
  map.delete(key);
  map.set(key, value);
  if (map.size > KEPT) map.delete(map.keys().next().value!);
}

/** el vinilo, si ya está preparado; se puede leer mientras se pinta la pantalla */
export const readyDisc = (id: number, album = false) => kept.get(discKey(id, album)) ?? null;

/** Lo prepara entero: de qué está hecho y la foto de su galleta. Pedirlo dos veces a la vez es pedirlo una. */
export function prepareDisc(id: number, album = false): Promise<ReadyAnswer> {
  const key = discKey(id, album);
  const have = kept.get(key);
  if (have) {
    keep(kept, key, have);
    return Promise.resolve({ disc: have });
  }
  let going = asking.get(key);
  if (!going) {
    going = prepare(key, id, album).finally(() => asking.delete(key));
    asking.set(key, going);
  }
  return going;
}

async function prepare(key: string, id: number, album: boolean): Promise<ReadyAnswer> {
  const answer = await askDisc(id, album).catch(() => ({ failed: true }) as const);
  if ("failed" in answer || !answer.disc) return answer as ReadyAnswer;
  const { disc } = answer;
  const got = await Promise.all(disc.labels.slice(0, 2).map((l) => l && fetchLabel(l)));
  const ready = { disc, photos: got.map((p) => p ?? null) };
  // sin alguna foto vale para ahora; la próxima vez se intenta de nuevo
  if (!disc.partial && !got.includes(undefined)) keep(kept, key, ready);
  return { disc: ready };
}

/** los colores de una portada, para componer una galleta; la que no llega tampoco se ve */
export const readyInks = (cover: string) => inks.get(cover) ?? null;
export async function prepareInks(cover: string): Promise<RGB[]> {
  const have = inks.get(cover);
  if (have) return have;
  const found = await soon(inksFrom(cover), PHOTO_MS, NEUTRAL);
  if (found !== NEUTRAL) keep(inks, cover, found);
  return found;
}

/** la foto de una galleta, si da para `across` puntos: más pequeña, la compuesta se ve mejor que un borrón */
export const loadLabel = async (shot: LabelShot, across = 90) => (await fetchLabel(shot, across)) ?? null;

/** `undefined`: no ha llegado, o no a tiempo */
async function fetchLabel({ src, at }: LabelShot, across = 90): Promise<LabelPhoto | null | undefined> {
  try {
    const image = new Image();
    image.src = src;
    if (!(await soon(image.decode().then(() => true), PHOTO_MS, false))) return undefined;
    const own = at.r * 2 * Math.min(image.naturalWidth, image.naturalHeight);
    return own < across ? null : { image, x: at.x, y: at.y, r: at.r };
  } catch {
    return undefined;
  }
}
