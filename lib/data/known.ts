import { getRepository } from "./index";
import type { PublicRecord } from "@/lib/public-record";
import type { Vinyl } from "@/lib/types";
import type {
  ActivityEvent,
  LibraryRepository,
  ListWithRecord,
  Profile,
  ProfileStats,
  Recommendation,
  ShallowProfile,
} from "./types";

/**
 * Lo que ya se sabe de una pantalla, mientras dura la visita.
 *
 * Lo cuentan dos: la tarjeta que se pulsa (un rack sabe su título, de quién es
 * y sus portadas) y la propia pantalla cuando ha leído lo suyo. Con ello se
 * pinta al llegar, sin esqueleto donde ya no hace falta, y se vuelve a leer por
 * detrás. Nunca es la verdad: la respuesta de la base la sustituye.
 *
 * Cuelga del repositorio, que es uno por cuenta: al entrar, salir o cambiar de
 * cuenta hay otro, y esto empieza vacío. Por eso se apunta con el repositorio
 * que leyó y no con el de ahora.
 */
export type Known = {
  /* un rack: entero si lo trae quien lo enseña, o lo que se sepa de él */
  list?: Partial<ListWithRecord>;
  items?: Vinyl[];
  /** lo último que entró, primero */
  covers?: string[];
  /* una persona */
  profile?: ShallowProfile & Partial<Profile>;
  stats?: ProfileStats;
  lists?: ListWithRecord[];
  mosaics?: Record<string, string[]>;
  records?: Vinyl[];
  filed?: Map<string, number>;
  wished?: Set<string>;
  picks?: string[];
  /* un artista */
  name?: string;
  /* un disco */
  record?: PublicRecord;
  /* Actividad */
  events?: ActivityEvent[];
  recommended?: { items: Recommendation[]; covers: Record<string, string[]> };
  liked?: unknown;
  /* Explorar */
  explore?: unknown;
  rows?: unknown[];
};

const MAX = 60;
const kept = new WeakMap<LibraryRepository, Map<string, Known>>();

/** la dirección, escrita siempre igual */
function keyOf(path: string) {
  const bare = path.split(/[?#]/)[0];
  try {
    return decodeURIComponent(bare).toLowerCase();
  } catch {
    return bare.toLowerCase();
  }
}

/** siempre el mismo objeto: se compara por identidad (useWarm) */
export const NOTHING: Known = {};

export const known = (repo: LibraryRepository, path: string): Known => kept.get(repo)?.get(keyOf(path)) ?? NOTHING;

export function learn(repo: LibraryRepository, path: string, what: Known) {
  let all = kept.get(repo);
  if (!all) kept.set(repo, (all = new Map()));
  const key = keyOf(path);
  const before = all.get(key);
  const next = { ...before };
  for (const [k, v] of Object.entries(what)) if (v !== undefined) (next as Record<string, unknown>)[k] = v;
  // lo último usado, al final: lo que sobra se cae por delante
  all.delete(key);
  all.set(key, next);
  if (all.size > MAX) all.delete(all.keys().next().value!);
  // de un rack también se sabe de quién es, y desde él se va a esa persona
  const owner = what.list?.owner;
  if (owner) {
    const home = `/u/${owner.username}`;
    if (!known(repo, home).profile) learn(repo, home, { profile: owner });
  }
}

/** lo que sabe una tarjeta no pisa lo que leyó la pantalla */
export function hint(path: string, what: Known) {
  const repo = getRepository();
  learn(repo, path, { ...what, ...known(repo, path) });
}

/** ya no existe, o no es para ti */
export const forget = (repo: LibraryRepository, path: string) => kept.get(repo)?.delete(keyOf(path));

/** el rack entero, si es lo que se tiene, y no solo su título */
export const wholeList = (list: Known["list"]) =>
  list?.id && list.slug && list.owner && list.visibility ? (list as ListWithRecord) : null;

/* ---- leer mientras llega la página ---- */

const SOON = 15_000;
const ahead = new WeakMap<LibraryRepository, Map<string, { at: number; read: Promise<unknown> }>>();

/**
 * La lectura de una pantalla, adelantada por su esqueleto.
 *
 * Mientras el servidor contesta ya se sabe qué hay que leer, así que el
 * esqueleto lo pide (`early`) y la pantalla recoge esa misma lectura en vez de
 * repetirla. Se recoge una vez: la siguiente visita vuelve a preguntar.
 */
export function readOnce<T>(repo: LibraryRepository, key: string, early: boolean, read: () => Promise<T>): Promise<T> {
  let all = ahead.get(repo);
  if (!all) ahead.set(repo, (all = new Map()));
  const had = all.get(key);
  if (!early) all.delete(key);
  if (had && Date.now() - had.at < SOON) return had.read as Promise<T>;
  const mine = read();
  if (early) {
    all.set(key, { at: Date.now(), read: mine });
    mine.catch(() => all.delete(key));
  }
  return mine;
}
