import { after, type Song } from "@/lib/sonando";

/**
 * Seguir la cara de un disco sin decir nada que no se sepa.
 *
 * Al reconocer una canción se sabe cuál es, pero no por qué minuto va: el
 * fragmento es un trozo de en medio, y nadie dice de cuál. Así que el nombre se
 * deja mientras sea muy probable que siga sonando (tres de cada cuatro veces); luego se enseña solo el
 * disco, que sigue siendo verdad, hasta que se reconozca la siguiente.
 */

/** lo que dura un fragmento, en segundos */
const CLIP = 30;
/** de una canción que no dice cuánto dura */
const LASTS = 270;
/** y una cara entera, por lo largo */
const SIDE = 1500;

export type Reach = {
  /** hasta aquí sigue sonando seguro: es lo que queda de fragmento */
  sure: number;
  /** a partir de aquí puede haber acabado ya */
  likely: number;
  /** ya se tendría que haber oído la siguiente: si no, es otra cosa */
  lost: number;
  /** si se calla después de esto, se ha acabado la cara */
  side: number;
};

/** segundos desde que se reconoce `at`, yendo por `inClip` de su fragmento */
export function reachOf(songs: Song[], at: number, inClip: number, learned: (index: number) => boolean): Reach {
  const long = (i: number) => Math.max(CLIP, songs[i]?.length || LASTS);
  const sure = Math.max(0, CLIP - inClip);
  // sin lista de canciones no se sabe ni cuándo acaba la cara
  if (songs.length === 0) return { sure, likely: sure, lost: SIDE, side: Infinity };
  const rest = long(at) - inClip;
  const likely = sure + (long(at) - CLIP) / 4;

  let side = sure;
  let lost = rest + 45;
  let waiting = true;
  for (let i = at; after(songs, i) === "next"; i++) {
    side += long(i + 1);
    if (!waiting) continue;
    lost += long(i + 1);
    // de esta sí se sabe cómo suena: no puede pasar sin que se note
    waiting = !learned(i + 1);
  }
  return { sure, likely, lost, side };
}
