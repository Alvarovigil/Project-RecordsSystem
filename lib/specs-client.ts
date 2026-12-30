import { soon } from "@/lib/soon";
import type { DiscFacts, RecordSpecs } from "@/lib/types";
import type { Dressed } from "@/lib/vinyl/found";

/**
 * La ficha técnica de una edición, pedida una sola vez por visita.
 *
 * La leen dos sitios de la misma pantalla: la chapa del aniversario, al abrir
 * el disco, y la ficha técnica, al desplegarla. Con esto, la segunda reutiliza
 * la respuesta de la primera en vez de volver a preguntar al catálogo. Un
 * fallo no se guarda, para que se pueda reintentar.
 */
export type SpecsAnswer = { specs: RecordSpecs; found?: Dressed } | { error: "limit" | "error" };

const asked = new Map<string, Promise<SpecsAnswer>>();

export function loadSpecs(discogsId: number, album = false): Promise<SpecsAnswer> {
  const key = `${discogsId}${album ? "&album=1" : ""}`;
  const known = asked.get(key);
  if (known) return known;
  const p: Promise<SpecsAnswer> = fetch(`/api/discogs/specs?id=${key}`)
    .then(async (r) => {
      if (r.status === 429) {
        hold(r);
        return { error: "limit" } as const;
      }
      if (!r.ok) return { error: "error" } as const;
      const { specs, found } = await r.json();
      return { specs: specs as RecordSpecs, found: found as Dressed | undefined };
    })
    .catch(() => ({ error: "error" }) as const)
    .then((answer) => {
      if ("error" in answer) asked.delete(key);
      return answer;
    });
  asked.set(key, p);
  return p;
}

/** tras un «demasiadas», nadie insiste hasta que pase lo que pide el catálogo */
let discsWait = 0;
function hold(r: Response) {
  const seconds = Number(r.headers.get("Retry-After"));
  discsWait = Date.now() + (seconds > 0 ? seconds : 60) * 1_000;
}

/**
 * `disc: null` es una respuesta: de esa edición no se sabe el disco, y volver a
 * preguntar no cambia nada. `failed` no lo es; con `wait`, los milisegundos que
 * hay que esperar antes de repetir.
 *
 * `found` es el disco que el servidor ya ha sacado de esa ficha y sus fotos. Si
 * no viene, aún no lo sabe y toca mirar las fotos aquí.
 */
export type FactsAnswer = { disc: DiscFacts | null; found?: Dressed } | { failed: true; wait?: number };

/** ni la petición ni la ficha entera pueden dejar el disco esperando para siempre */
const ASK_MS = 15_000;
const discs = new Map<string, Promise<FactsAnswer>>();

/**
 * De qué está hecho el disco de una edición. Si alguien ya ha pedido la ficha
 * entera en esta visita, sale de ahí; si no, se pregunta solo por el disco, que
 * casi siempre está guardado y no gasta consultas del catálogo. Un fallo no se
 * guarda; cuándo repetir lo decide quien pregunta (lib/vinyl/ask).
 */
export async function loadDisc(discogsId: number, album = false): Promise<FactsAnswer> {
  const key = `${discogsId}${album ? "&album=1" : ""}`;
  const whole = asked.get(key);
  const answer = whole && (await soon(whole, ASK_MS, null));
  if (answer && "specs" in answer) return { disc: answer.specs.disc ?? null, found: answer.found };
  const known = discs.get(key);
  if (known) return known;
  const wait = discsWait - Date.now();
  if (wait > 0) return { failed: true, wait };
  const p = soon(askFacts(key), ASK_MS, { failed: true } as const).then((facts) => {
    if ("failed" in facts) discs.delete(key);
    return facts;
  });
  discs.set(key, p);
  return p;
}

async function askFacts(key: string): Promise<FactsAnswer> {
  try {
    const r = await fetch(`/api/discogs/specs?id=${key}&disc=1`);
    if (r.status === 429) {
      hold(r);
      return { failed: true, wait: discsWait - Date.now() };
    }
    // no existe, o no es un número: repetirlo da lo mismo
    if (r.status === 404 || r.status === 400) return { disc: null };
    if (!r.ok) return { failed: true };
    const { disc, found } = (await r.json()) as { disc?: DiscFacts | null; found?: Dressed };
    return { disc: disc ?? null, found };
  } catch {
    return { failed: true };
  }
}
