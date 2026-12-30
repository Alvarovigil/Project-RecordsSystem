import { loadDisc } from "@/lib/specs-client";
import { DISCS_AT_ONCE, discOut, drawn, inOrder, LOOK_AT, remembered, shotsIn, type Disc, type LabelShot, type Looked } from "./found";
import { readLabelPhoto, type LabelPhoto, type Pixels } from "./label";

export type { Disc, LabelShot } from "./found";

/** `null`: no es un vinilo o no se sabe dibujar. `failed`: no se ha podido saber, y se puede repetir */
export type DiscAnswer = { disc: Disc | null } | { failed: true; wait?: number };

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

async function lookOnce(thumb: string): Promise<Looked> {
  try {
    const img = new Image();
    // `probe`: son para mirarlas y tirarlas, no para el cajón de las portadas (sw.js)
    img.src = `${thumb}&probe=1`;
    await img.decode();
    const k = Math.min(1, LOOK_AT / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * k);
    canvas.height = Math.round(img.naturalHeight * k);
    const g = canvas.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    const { data, width, height } = g.getImageData(0, 0, canvas.width, canvas.height);
    return await read({ data, width, height });
  } catch {
    return undefined;
  }
}
const look = remembered(lookOnce);

/** lo que ya sabe el servidor, que lo ha mirado una vez para todos; si no lo sabe, se mira aquí */
async function find(id: number, album: boolean): Promise<DiscAnswer> {
  const answer = await loadDisc(id, album);
  if ("failed" in answer) return answer;
  if (!answer.disc) return { disc: null };
  if (answer.found !== undefined) return { disc: discOut(answer.found, answer.disc) };
  const { disc, missed } = await drawn(answer.disc, look);
  // el color solo podía verse en una foto que no ha llegado
  if (!disc && missed) return { failed: true };
  const out = discOut(disc, answer.disc);
  return { disc: out && missed ? { ...out, partial: true } : out };
}

/** todas las galletas que hay en las fotos: puede haber una por cara */
export async function labelsOf(id: number): Promise<LabelShot[]> {
  const answer = await loadDisc(id);
  const facts = "disc" in answer ? answer.disc : null;
  if (!facts?.photos) return [];
  return inOrder(facts, (await shotsIn(facts.photos, look, () => false)).labels);
}

const known = new Map<string, Promise<DiscAnswer>>();
const keyOf = (id: number, album: boolean) => `${id}${album}`;

export function askDisc(id: number, album = false): Promise<DiscAnswer> {
  const key = keyOf(id, album);
  let answer = known.get(key);
  if (!answer) {
    answer = find(id, album);
    known.set(key, answer);
    // lo que falló, o salió sin alguna foto, no se guarda: la próxima vez se mira otra vez
    void answer.then(
      (a) => ("failed" in a || a.disc?.partial) && known.delete(key),
      () => known.delete(key),
    );
  }
  return answer;
}

/** el disco, o nada si no lo hay o ahora no se puede saber */
export async function discFor(id: number, album = false): Promise<Disc | null> {
  const answer = await askDisc(id, album);
  return "disc" in answer ? answer.disc : null;
}

const primed = new Set<number>();

/**
 * Trae de golpe los discos de una estantería que el servidor ya tiene mirados,
 * para que al abrir uno esté ahí. Nunca gasta catálogo: los que falten se
 * resuelven al abrirlos, como siempre. Se puede llamar cuantas veces se quiera
 * con la lista entera: cada disco se pide una sola vez, y un fallo no se nota.
 */
export async function primeDiscs(ids: (number | null | undefined)[]): Promise<void> {
  const want = [...new Set(ids)].filter((id): id is number => Boolean(id) && !primed.has(id!) && !known.has(keyOf(id!, false)));
  want.forEach((id) => primed.add(id));
  const lots: number[][] = [];
  for (let i = 0; i < want.length; i += DISCS_AT_ONCE) lots.push(want.slice(i, i + DISCS_AT_ONCE));
  await Promise.all(
    lots.map(async (lot) => {
      try {
        // en orden: la misma estantería da siempre la misma dirección, y sale de la caché
        const r = await fetch(`/api/vinyl/discs?ids=${lot.sort((a, b) => a - b).join(",")}`);
        if (!r.ok) throw new Error(String(r.status));
        const { discs } = (await r.json()) as { discs: Record<string, Disc | null | undefined> };
        for (const id of lot) {
          const key = keyOf(id, false);
          const found = discs[id];
          if (found === undefined || known.has(key)) continue;
          known.set(key, Promise.resolve({ disc: found && discOut(found, found.facts) }));
        }
      } catch {
        lot.forEach((id) => primed.delete(id));
      }
    }),
  );
}
