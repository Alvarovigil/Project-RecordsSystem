import type { Guess } from "./songbook";

/**
 * Cuándo creerse lo que dice el oído.
 *
 * Poner un nombre equivocado es peor que tardar dos segundos más. Así que hace
 * falta que coincidan dos escuchas seguidas, y no solo en la canción: la segunda
 * tiene que ir por donde tocaba, tantos segundos más adelante como han pasado.
 * Eso por azar no ocurre. Solo si coincide muchísimo vale con una.
 *
 * Los números salen de medir con unas mil canciones y una habitación simulada.
 */

/** menos que esto es ruido: ni para empezar a sospechar */
export const FAINT = 9;
/** con dos seguidas que encajan, basta con que sumen esto */
const PAIR = 26;
/** y así de clara, a la primera */
export const CLEAR = 30;
/** segundos que puede bailar la segunda, y hasta cuándo se la espera */
const DRIFT = 0.35;
const PATIENCE = 7;

export type Heard = Guess & { when: number };

/** lo que se cree, según lo de antes y lo de ahora; `when`, en segundos */
export function believe(before: Heard | null, now: Heard): boolean {
  if (now.score >= CLEAR) return true;
  if (now.score < FAINT || !before || before.score < FAINT || before.song !== now.song) return false;
  const passed = now.when - before.when;
  return (
    passed > 0 &&
    passed <= PATIENCE &&
    before.score + now.score >= PAIR &&
    Math.abs(now.at - before.at - passed * now.speed) <= DRIFT
  );
}
