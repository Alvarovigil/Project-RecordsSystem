import { eachPair, faster, HOP, peaksOf, RATE, type Peaks } from "./print";

/** qué canción, con cuántas coincidencias, por dónde va del fragmento y a qué velocidad gira */
export type Guess = { song: number; score: number; at: number; speed: number };

/** cada columna del dibujo, en segundos */
export const COLUMN = HOP / RATE;
/** dos coincidencias son de la misma si caen a menos de estas columnas */
const LOOSE = 3;
const SHIFT = 5001;
const BUCKETS = 1 << 18;
const bucketOf = (pair: number) => (Math.imul(pair, 0x9e3779b1) >>> 14) & (BUCKETS - 1);

/** un giradiscos no va clavado: de un 2 % lento a un 2 % rápido */
export const SPEEDS = [1, 0.995, 1.005, 0.99, 1.01, 0.985, 1.015, 0.98, 1.02];

/**
 * Las huellas de una colección, listas para buscar.
 *
 * Cada pareja cuelga de su casilla en una lista enlazada: añadir una canción
 * mientras suena otra no obliga a reordenar nada.
 */
export class Songbook {
  private head = new Int32Array(BUCKETS).fill(-1);
  private pair = new Uint32Array(1 << 16);
  /** la canción y la columna, juntas */
  private where = new Uint32Array(1 << 16);
  private next = new Int32Array(1 << 16);
  private used = 0;
  private votes = new Uint32Array(1 << 14);
  songs = 0;

  /** devuelve su número */
  add(peaks: Peaks): number {
    const song = this.songs++;
    eachPair(peaks, (pair, at) => {
      if (this.used === this.pair.length) this.grow();
      const b = bucketOf(pair);
      this.pair[this.used] = pair;
      this.where[this.used] = song * 2048 + Math.min(at, 2047);
      this.next[this.used] = this.head[b];
      this.head[b] = this.used++;
    });
    return song;
  }

  private grow() {
    const twice = <T extends Uint32Array | Int32Array>(a: T, make: new (n: number) => T) => {
      const b = new make(a.length * 2);
      b.set(a);
      return b;
    };
    this.pair = twice(this.pair, Uint32Array);
    this.where = twice(this.where, Uint32Array);
    this.next = twice(this.next, Int32Array);
  }

  /** la que más coincide a esta velocidad */
  private once(x: Float32Array, speed: number): Guess {
    let n = 0;
    eachPair(peaksOf(faster(x, 1 / speed)), (pair, at) => {
      for (let e = this.head[bucketOf(pair)]; e >= 0; e = this.next[e]) {
        if (this.pair[e] !== pair) continue;
        if (n === this.votes.length) {
          const more = new Uint32Array(n * 2);
          more.set(this.votes);
          this.votes = more;
        }
        const w = this.where[e];
        // la misma canción por el mismo sitio: solo eso suma
        this.votes[n++] = (w >>> 11) * 4096 + Math.floor(((w & 2047) - at + SHIFT) / LOOSE);
      }
    });
    const votes = this.votes.subarray(0, n).sort();
    let best = 0;
    let score = 0;
    for (let i = 0, run = 0; i < n; i++) {
      run = i > 0 && votes[i] === votes[i - 1] ? run + 1 : 1;
      if (run > score) {
        score = run;
        best = votes[i];
      }
    }
    return { song: score ? best >>> 12 : -1, score, at: ((best & 4095) * LOOSE - SHIFT + 1) * COLUMN, speed };
  }

  /** `first`: a la que se sabe que gira el plato. Si con esa basta, no se prueban más */
  ask(x: Float32Array, first = 1, enough = Infinity): Guess {
    let best = this.once(x, first);
    for (const speed of SPEEDS) {
      if (best.score >= enough) break;
      if (speed === first) continue;
      const guess = this.once(x, speed);
      if (guess.score > best.score) best = guess;
    }
    return best;
  }
}
