/**
 * Las huellas aprendidas, guardadas en este navegador.
 *
 * Solo huellas: unos 2,6 KB por canción, y de ellas no se puede volver a la
 * música. Si no se puede guardar (navegación privada), se aprende otra vez.
 */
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
      const ask = indexedDB.open(NAME, 1);
      ask.onupgradeneeded = () => {
        ask.result.createObjectStore(PRINTS);
        ask.result.createObjectStore(RECORDS);
      };
      ask.onsuccess = () => {
        // en segundo plano el sistema puede cerrarla: a la próxima, otra
        ask.result.onclose = () => (opening = undefined);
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
