import { COLUMN } from "./songbook";
import { eachPair, faster, peaksOf, RATE, type Peaks } from "./print";

/**
 * El hilo de una canción que ya se sabe: ¿sigue por donde tocaba?
 *
 * Buscar entre mil canciones pide muchas coincidencias. Comprobar una, en el
 * segundo exacto en que tendría que ir, pide muy pocas: otra canción no pasa de
 * una. Por eso un cambio en seco se nota en unos cuatro segundos.
 */

/** lo que se escucha cada vez, en segundos */
export const CHECK = 4;
/** con esto sigue siendo ella; con menos de `GONE`, no */
export const STILL = 8;
export const GONE = 3;
const LOOSE = 3;

export class Thread {
  private pairs = new Map<number, number[]>();
  /** lo que dura la huella, en segundos */
  readonly length: number;

  constructor(peaks: Peaks) {
    eachPair(peaks, (pair, at) => {
      const all = this.pairs.get(pair);
      if (all) all.push(at);
      else this.pairs.set(pair, [at]);
    });
    this.length = ((peaks.at(-1) ?? 0) >>> 9) * COLUMN;
  }

  /** `at`: por dónde tendría que ir al acabar `x`, con unos segundos de holgura */
  check(x: Float32Array, at: number, speed: number, slack = 0.4): { score: number; at: number } {
    const wide = Math.ceil(slack / COLUMN);
    const from = Math.round((at - (x.length / RATE) * speed) / COLUMN) - wide;
    const votes = new Uint16Array(wide * 2 + 1);
    eachPair(peaksOf(faster(x, 1 / speed)), (pair, t) => {
      for (const u of this.pairs.get(pair) ?? []) {
        const k = u - t - from;
        if (k >= 0 && k < votes.length) votes[k]++;
      }
    });
    let score = 0;
    let best = wide;
    for (let k = 0; k < votes.length; k++) {
      let sum = 0;
      for (let j = 0; j < LOOSE; j++) sum += votes[k + j] ?? 0;
      if (sum > score) {
        score = sum;
        best = k + 1;
      }
    }
    return { score, at: at + (best - wide) * COLUMN };
  }
}
