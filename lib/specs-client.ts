import type { DiscFacts, RecordSpecs } from "@/lib/types";

/**
 * La ficha técnica de una edición, pedida una sola vez por visita.
 *
 * La leen dos sitios de la misma pantalla: la chapa del aniversario, al abrir
 * el disco, y la ficha técnica, al desplegarla. Con esto, la segunda reutiliza
 * la respuesta de la primera en vez de volver a preguntar al catálogo. Un
 * fallo no se guarda, para que se pueda reintentar.
 */
export type SpecsAnswer = { specs: RecordSpecs } | { error: "limit" | "error" };

const asked = new Map<string, Promise<SpecsAnswer>>();

export function loadSpecs(discogsId: number, album = false): Promise<SpecsAnswer> {
  const key = `${discogsId}${album ? "&album=1" : ""}`;
  const known = asked.get(key);
  if (known) return known;
  const p: Promise<SpecsAnswer> = fetch(`/api/discogs/specs?id=${key}`)
    .then(async (r) => {
      if (r.status === 429) return { error: "limit" } as const;
      if (!r.ok) return { error: "error" } as const;
      const { specs } = await r.json();
      return { specs: specs as RecordSpecs };
    })
    .catch(() => ({ error: "error" }) as const)
    .then((answer) => {
      if ("error" in answer) asked.delete(key);
      return answer;
    });
  asked.set(key, p);
  return p;
}

/** tras un «demasiadas», no se insiste hasta que pase el minuto */
let discsWait = 0;
const discs = new Map<string, Promise<DiscFacts | null>>();

/**
 * De qué está hecho el disco de una edición. Si alguien ya ha pedido la ficha
 * entera en esta visita, sale de ahí; si no, se pregunta solo por el disco, que
 * casi siempre está guardado y no gasta consultas del catálogo. Es un adorno:
 * si no se puede, no pasa nada y se prueba otra vez más tarde.
 */
export async function loadDisc(discogsId: number, album = false): Promise<DiscFacts | null> {
  const key = `${discogsId}${album ? "&album=1" : ""}`;
  const whole = await asked.get(key);
  if (whole && "specs" in whole) return whole.specs.disc ?? null;
  const known = discs.get(key);
  if (known) return known;
  if (Date.now() < discsWait) return null;
  const p = fetch(`/api/discogs/specs?id=${key}&disc=1`)
    .then(async (r) => {
      if (r.status === 429) discsWait = Date.now() + 60_000;
      return r.ok ? (((await r.json()).disc as DiscFacts) ?? null) : null;
    })
    .catch(() => null)
    .then((facts) => {
      if (!facts) discs.delete(key);
      return facts;
    });
  discs.set(key, p);
  return p;
}
