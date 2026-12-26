import type { RecordSpecs } from "@/lib/types";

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
