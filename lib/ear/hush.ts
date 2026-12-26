import { powers, RATE } from "./print";

/**
 * ¿Suena música, o solo la habitación?
 *
 * Entre dos canciones de un vinilo no hay silencio: hay aguja, motor y sala. Y
 * una canción puede bajar mucho sin haberse acabado. El volumen solo no lo
 * distingue; el dibujo sí: lo que suena a música sigue ahí una décima después,
 * y el ruido no se parece a sí mismo. Se da por callado cuando baja y, además,
 * ha dejado de tener forma.
 *
 * Medido con trescientas canciones: los huecos se notan siempre antes de un
 * segundo, y el volumen a secas se equivocaba diez veces más.
 */

const SIZE = 1024;
const STEP = 512;
/** de 150 a 4500 Hz: por debajo manda el motor del plato */
const LOW = 14;
const HIGH = 420;
const TONES = HIGH - LOW;
/** columnas que se miran: tres cuartos de segundo */
const SPAN = 16;
/** dos columnas que no comparten ni una muestra */
const APART = 3;
/** por debajo de este parecido consigo mismo, es ruido */
const SHAPE = 0.06;
/** y tiene que haber bajado esto de la música, en dB */
const DROP = 7;
/** por debajo no hay nada; el mismo listón que los dibujos (lib/sound-meter) */
const SILENCE = 10 ** (-56 / 10);
/**
 * Una conversación también tiene forma, pero no la aguanta: un cuarto de segundo
 * después la voz ya está en otro tono, y una nota o un acorde siguen ahí. Medido
 * con 311 canciones y con voces de una a tres personas a la vez.
 */
const LATER = 6;
const TALK = 0.09;
/** diez segundos en los que mirarlo, y con seis ya se puede decir */
const LONG = 215;
const ENOUGH = 130;
/** lo que se recuerda de cómo de fuerte estaba la música, en columnas */
const MEMORY = 320;
/** un hueco es lo más flojo que se ha oído últimamente: con este margen, en dB, y en estos segundos */
const FLOOR = 3;
const LATELY = 240;

export class Hush {
  private rest = new Float32Array(0);
  private shapes: Float32Array[] = [];
  private alike: number[] = [];
  /** lo que aguanta la forma, en lo que ha sonado últimamente */
  private holds: number[] = [];
  private levels: number[] = [];
  private loud: number[] = [];
  /** lo más flojo de cada segundo */
  private lows: number[] = [];
  private columns = 0;
  /** segundos seguidos callado, y segundos seguidos sonando */
  quiet = 0;
  music = 0;

  /** parece gente hablando; null si aún no se sabe */
  get talk(): boolean | null {
    if (this.holds.length < ENOUGH) return null;
    return this.holds.reduce((a, b) => a + b, 0) / this.holds.length < TALK;
  }

  push(x: Float32Array) {
    const all = new Float32Array(this.rest.length + x.length);
    all.set(this.rest);
    all.set(x, this.rest.length);
    let at = 0;
    for (; at + SIZE <= all.length; at += STEP) this.column(all.subarray(at, at + SIZE));
    this.rest = all.slice(at);
  }

  private column(x: Float32Array) {
    let power = 0;
    for (const v of x) power += v * v;
    const p = powers(x);
    const shape = new Float32Array(TONES);
    let level = 0;
    for (let f = 0; f < TONES; f++) level += shape[f] = Math.log(p[LOW + f] + 1e-12);
    level = (level / TONES) * 4.343;
    // fuera la cuesta: solo lo que sobresale de sus vecinos
    const sums = new Float32Array(TONES + 1);
    for (let f = 0; f < TONES; f++) sums[f + 1] = sums[f] + shape[f];
    let square = 0;
    for (let f = 0; f < TONES; f++) {
      const a = Math.max(0, f - 10);
      const b = Math.min(TONES, f + 11);
      shape[f] -= (sums[b] - sums[a]) / (b - a);
      square += shape[f] * shape[f];
    }
    const size = Math.sqrt(square) || 1;
    for (let f = 0; f < TONES; f++) shape[f] /= size;

    const before = this.shapes.at(-APART);
    let same = 0;
    if (before) for (let f = 0; f < TONES; f++) same += shape[f] * before[f];
    const early = this.shapes.at(-LATER);
    let held = 0;
    if (early) for (let f = 0; f < TONES; f++) held += shape[f] * early[f];
    keep(this.shapes, shape, LATER);
    keep(this.alike, same, SPAN - APART);
    keep(this.levels, level, SPAN);

    const now = middle(this.levels);
    const shapeless = this.alike.length === SPAN - APART && middle(this.alike) < SHAPE;
    const usual = this.loud.length > 40 ? [...this.loud].sort((a, b) => a - b)[Math.floor(this.loud.length * 0.8)] : null;
    if (this.columns++ % Math.round(RATE / STEP) === 0) keep(this.lows, now, LATELY);
    else this.lows[this.lows.length - 1] = Math.min(this.lows[this.lows.length - 1], now);
    const lowest = now < Math.min(...this.lows) + FLOOR;
    const silent = power / SIZE < SILENCE || (shapeless && lowest && (usual === null || now < usual - DROP));
    const took = STEP / RATE;
    // recién abierto aún no se sabe: ni una cosa ni la otra
    if (!silent && this.alike.length < SPAN - APART) return;
    if (silent) {
      this.quiet += took;
      this.music = 0;
      if (this.quiet > 1) this.holds = [];
    } else {
      if (early) keep(this.holds, held, LONG);
      this.music += took;
      this.quiet = 0;
      keep(this.loud, now, MEMORY);
    }
  }
}

function keep<T>(list: T[], one: T, most: number) {
  list.push(one);
  if (list.length > most) list.shift();
}
const middle = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;
