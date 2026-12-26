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
 * ¿Gente hablando? Una conversación también tiene forma. Lo que la separa de una
 * canción son tres cosas juntas, en los últimos diez segundos:
 *
 * - lo que aguanta la forma: un cuarto de segundo después la voz ya está en otro
 *   tono, y una nota o un acorde siguen ahí;
 * - el pulso: los golpes de una base se repiten a compás, y los de hablar no;
 * - lo que brinca el volumen: hablando sube y baja en cada sílaba.
 *
 * Ninguna basta sola. El rap casi no aguanta la forma, pero lleva compás; un
 * piano solo no lleva compás, pero la aguanta.
 */
const LATER = 6;
const LONG = 215;
/**
 * El peso de cada una; por debajo de cero, voz. Ajustado con 404 canciones (93 de
 * rap) y 94 personas de verdad, solas, en grupo y con ruido de cocina, en salas y
 * micros simulados: la mitad para ajustar y la otra mitad para medir.
 */
const TALK = { hold: 0.85, pulse: 1, jump: -0.045, bias: -0.04 };
/** los golpes se miran por separado del bombo a los platos */
const BANDS = [3, 7, 14, 28, 56, 110, 220, 420];
/** el compás: entre un tercio de segundo y un segundo y medio, y sus múltiplos hasta cinco */
const SHORTEST = 8;
const LONGEST = 36;
const FARTHEST = 107;
/** lo que se recuerda de cómo de fuerte estaba la música, en columnas */
const MEMORY = 320;
/** un hueco es lo más flojo que se ha oído últimamente: con este margen, en dB, y en estos segundos */
const FLOOR = 3;
const LATELY = 240;

export class Hush {
  private rest = new Float32Array(0);
  private shapes: Float32Array[] = [];
  private alike: number[] = [];
  /** de cada columna de los últimos diez segundos: lo que aguanta la forma, los golpes y el volumen */
  private last: { held: number; hits: number[]; level: number }[] = [];
  private bands: number[] | null = null;
  private told: { at: number; talk: boolean } | null = null;
  private levels: number[] = [];
  private loud: number[] = [];
  /** lo más flojo de cada segundo */
  private lows: number[] = [];
  private columns = 0;
  /** segundos seguidos callado, y segundos seguidos sonando */
  quiet = 0;
  music = 0;

  /** parece gente hablando; null si aún no se sabe. Se mira dos veces por segundo */
  get talk(): boolean | null {
    if (this.last.length < LONG) return null;
    if (!this.told || this.columns - this.told.at >= 11) {
      const { hold, pulse, jump } = this.signs;
      this.told = { at: this.columns, talk: hold * TALK.hold + pulse * TALK.pulse + jump * TALK.jump + TALK.bias < 0 };
    }
    return this.told.talk;
  }

  private get signs() {
    const { last } = this;
    let hold = 0;
    let jump = 0;
    last.forEach(({ held, level }, i) => {
      hold += held / last.length;
      if (i > 0) jump += Math.abs(level - last[i - 1].level) / (last.length - 1);
    });
    return { hold, pulse: pulseOf(last.map((c) => c.hits)), jump };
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
    let total = 1e-12;
    for (let f = LOW; f < HIGH; f++) total += p[f];
    const bands = BANDS.slice(1).map((to, i) => {
      let sum = 1e-9;
      for (let f = BANDS[i]; f < to; f++) sum += p[f];
      return Math.log(sum);
    });
    const hits = bands.map((b, i) => Math.max(0, b - (this.bands?.[i] ?? b)));
    this.bands = bands;
    if (early) keep(this.last, { held, hits, level: 10 * Math.log10(total) }, LONG);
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
      if (this.quiet > 1) this.last = [];
    } else {
      this.music += took;
      this.quiet = 0;
      keep(this.loud, now, MEMORY);
    }
  }
}

/** cuánto se repiten los golpes a compás: el mejor pulso, contado también en sus múltiplos */
function pulseOf(hits: number[][]): number {
  const again = new Float32Array(FARTHEST + 1);
  for (let b = 0; b < hits[0].length; b++) {
    const x = Float32Array.from(hits, (h) => h[b]);
    const mean = x.reduce((a, v) => a + v, 0) / x.length;
    let power = 1e-9;
    for (let i = 0; i < x.length; i++) power += ((x[i] -= mean) * x[i]) / x.length;
    for (let lag = SHORTEST; lag <= FARTHEST; lag++) {
      let sum = 0;
      for (let i = lag; i < x.length; i++) sum += x[i] * x[i - lag];
      again[lag] += sum / (x.length - lag) / power / hits[0].length;
    }
  }
  let best = -1;
  for (let every = SHORTEST; every < LONGEST; every += 0.25) {
    let sum = 0;
    let n = 0;
    for (let lag = every; lag <= FARTHEST; lag += every, n++) {
      const k = Math.floor(lag);
      sum += again[k] + ((again[k + 1] ?? again[k]) - again[k]) * (lag - k);
    }
    if (n >= 3) best = Math.max(best, sum / n);
  }
  return best;
}
function keep<T>(list: T[], one: T, most: number) {
  list.push(one);
  if (list.length > most) list.shift();
}
const middle = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;
