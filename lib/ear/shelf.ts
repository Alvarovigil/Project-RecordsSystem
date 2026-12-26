/**
 * Las huellas aprendidas, guardadas en este navegador.
 *
 * Solo huellas: unos 2,6 KB por canción, y de ellas no se puede volver a la
 * música. Las que se han oído enteras en casa ocupan más, unos 20 KB, y se
 * guardan las últimas `MOST`. Si no se puede guardar (navegación privada), se
 * aprende otra vez.
 */
import type { Whole } from "./listener";
import type { Peaks } from "./print";

/** las canciones de un disco que tienen fragmento: título → dirección */
export type Clips = {
  clips: Record<string, string>;
  /** son los del disco, y no canciones sueltas de su artista */
  whole: boolean;
  when: number;
};

const NAME = "rackr-oido";
const PRINTS = "huellas";
const RECORDS = "discos";
const WHOLES = "enteras";
/** unos 8 MB, lo que llenan */
const MOST = 400;

let opening: Promise<IDBDatabase | null> | undefined;
const open = () =>
  (opening ??= new Promise((finish) => {
    const done = (db: IDBDatabase | null) => {
      clearTimeout(t);
      if (!db) opening = undefined;
      finish(db);
    };
    // hay navegadores que a veces no contestan
    const t = setTimeout(() => done(null), 5000);
    try {
      const ask = indexedDB.open(NAME, 2);
      ask.onupgradeneeded = () => {
        for (const store of [PRINTS, RECORDS, WHOLES])
          if (!ask.result.objectStoreNames.contains(store)) ask.result.createObjectStore(store);
      };
      ask.onsuccess = () => {
        // en segundo plano el sistema puede cerrarla: a la próxima, otra
        ask.result.onclose = () => (opening = undefined);
        // otra pestaña trae una versión nueva: no se la bloquea
        ask.result.onversionchange = () => {
          ask.result.close();
          opening = undefined;
        };
        done(ask.result);
      };
      ask.onerror = ask.onblocked = () => done(null);
    } catch {
      done(null);
    }
  }));

async function get<T>(store: string, keys: string[]): Promise<(T | undefined)[]> {
  const db = await open();
  if (!db || keys.length === 0) return keys.map(() => undefined);
  try {
    const from = db.transaction(store).objectStore(store);
    return await Promise.all(
      keys.map(
        (key) =>
          new Promise<T | undefined>((done) => {
            const ask = from.get(key);
            ask.onsuccess = () => done(ask.result as T | undefined);
            ask.onerror = () => done(undefined);
          }),
      ),
    );
  } catch {
    opening = undefined;
    return keys.map(() => undefined);
  }
}

async function put(store: string, key: string, value: unknown) {
  const db = await open();
  try {
    // sin sitio, o cerrada: se queda en la memoria de esta visita
    const t = db?.transaction(store, "readwrite");
    if (t) t.onabort = (e) => e.preventDefault();
    t?.objectStore(store).put(value, key);
  } catch {
    opening = undefined;
  }
}

export const printsOf = (clips: string[]) => get<Peaks>(PRINTS, clips);
export const keepPrint = (clip: string, peaks: Peaks) => put(PRINTS, clip, peaks);
export const clipsKept = async (record: string) => (await get<Clips>(RECORDS, [record]))[0];
export const keepClips = (record: string, clips: Clips) => put(RECORDS, record, clips);

type Kept = Whole & { when: number };
export const wholesOf = (clips: string[]) => get<Kept>(WHOLES, clips);
export async function forgetWhole(clip: string) {
  const db = await open();
  try {
    db?.transaction(WHOLES, "readwrite").objectStore(WHOLES).delete(clip);
  } catch {
    opening = undefined;
  }
}
/** guarda una entera; si ya no caben, se va la más antigua */
export async function keepWhole(clip: string, whole: Whole) {
  await put(WHOLES, clip, { ...whole, when: Date.now() } satisfies Kept);
  const db = await open();
  try {
    const store = db?.transaction(WHOLES, "readwrite").objectStore(WHOLES);
    const count = store?.count();
    if (!store || !count) return;
    count.onsuccess = () => {
      if (count.result <= MOST) return;
      let oldest: { key: IDBValidKey; when: number } | null = null;
      const walk = store.openCursor();
      walk.onsuccess = () => {
        const at = walk.result;
        if (at) {
          const { when } = at.value as Kept;
          if (!oldest || when < oldest.when) oldest = { key: at.key, when };
          at.continue();
        } else if (oldest) store.delete(oldest.key);
      };
    };
  } catch {
    opening = undefined;
  }
}
