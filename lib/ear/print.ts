/**
 * La huella de un trozo de música.
 *
 * Es la idea de Shazam: del dibujo del sonido (tiempo por tono) quedan solo los
 * puntos que sobresalen, y cada uno se empareja con los que vienen detrás. Una
 * pareja —dos tonos y lo que hay entre ellos— sobrevive a una habitación, a un
 * altavoz y a gente hablando, porque no depende de lo fuerte que suene nada.
 *
 * Todo esto es cuenta pura: ni micro, ni red, ni navegador.
 */

export const RATE = 11025;
const SIZE = 1024;
/** muestras entre una columna del dibujo y la siguiente */
export const HOP = 256;
/** hasta unos 4,5 kHz: por encima, una habitación ya no deja nada */
const TONES = 420;
/** los más graves son zumbido y motor del plato */
const DEAF = 12;
const PER_SECOND = 22;
const FAN = 8;
/** columnas entre los dos puntos de una pareja, y tonos */
const NEAR = 2;
const FAR = 64;
const APART = 100;

/** un punto en 32 bits: la columna y el tono. Es lo único que se guarda */
export type Peaks = Uint32Array;
const point = (t: number, f: number) => t * 512 + f;

const HANN = Float32Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (SIZE - 1)));
const COS = Float32Array.from({ length: SIZE / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / SIZE));
const SIN = Float32Array.from({ length: SIZE / 2 }, (_, i) => -Math.sin((2 * Math.PI * i) / SIZE));
const FLIP = Uint16Array.from({ length: SIZE }, (_, i) => {
  let r = 0;
  for (let b = 1, k = i; b < SIZE; b <<= 1, k >>= 1) r = (r << 1) | (k & 1);
  return r;
});

function fft(re: Float32Array, im: Float32Array) {
  for (let half = 1; half < SIZE; half <<= 1) {
    const stride = SIZE / (half << 1);
    for (let from = 0; from < SIZE; from += half << 1)
      for (let k = 0; k < half; k++) {
        const a = from + k;
        const b = a + half;
        const c = COS[k * stride];
        const s = SIN[k * stride];
        const x = re[b] * c - im[b] * s;
        const y = re[b] * s + im[b] * c;
        re[b] = re[a] - x;
        im[b] = im[a] - y;
        re[a] += x;
        im[a] += y;
      }
  }
}

/** la fuerza de cada tono en una sola columna */
export function powers(x: Float32Array): Float32Array {
  const re = new Float32Array(SIZE);
  const im = new Float32Array(SIZE);
  for (let i = 0; i < SIZE; i++) re[i] = x[FLIP[i]] * HANN[FLIP[i]];
  fft(re, im);
  return Float32Array.from({ length: SIZE / 2 }, (_, f) => re[f] * re[f] + im[f] * im[f]);
}

/** el dibujo: `rows` columnas de tiempo por TONES tonos, en logaritmo */
function picture(x: Float32Array, rows: number): Float32Array {
  const out = new Float32Array(rows * TONES);
  const re = new Float32Array(SIZE);
  const im = new Float32Array(SIZE);
  // dos columnas de una vez: una en la parte real y otra en la imaginaria
  for (let t = 0; t < rows; t += 2) {
    const a = t * HOP;
    const two = t + 1 < rows;
    for (let i = 0; i < SIZE; i++) {
      const j = FLIP[i];
      re[i] = x[a + j] * HANN[j];
      im[i] = two ? x[a + HOP + j] * HANN[j] : 0;
    }
    fft(re, im);
    for (let f = DEAF; f < TONES; f++) {
      const g = SIZE - f;
      out[t * TONES + f] = Math.log(Math.hypot(re[f] + re[g], im[f] - im[g]) / 2 + 1e-5);
      if (two) out[(t + 1) * TONES + f] = Math.log(Math.hypot(im[f] + im[g], re[g] - re[f]) / 2 + 1e-5);
    }
    for (let f = 0; f < DEAF; f++) {
      out[t * TONES + f] = -20;
      if (two) out[(t + 1) * TONES + f] = -20;
    }
  }
  return out;
}

/** el mayor de los `reach` de cada lado, a lo largo de una línea de `n` valores */
function widest(from: Float32Array, to: Float32Array, start: number, step: number, n: number, reach: number, queue: Int32Array) {
  let head = 0;
  let tail = 0;
  for (let i = 0; i < n + reach; i++) {
    if (i < n) {
      const v = from[start + i * step];
      while (tail > head && from[start + queue[tail - 1] * step] <= v) tail--;
      queue[tail++] = i;
    }
    const at = i - reach;
    if (at < 0) continue;
    while (queue[head] < at - reach) head++;
    to[start + at * step] = from[start + queue[head] * step];
  }
}

/** los puntos que sobresalen, en orden */
export function peaksOf(x: Float32Array): Peaks {
  const rows = Math.floor((x.length - SIZE) / HOP);
  if (rows < 20) return new Uint32Array(0);
  const m = picture(x, rows);
  // lo que suena siempre igual en un tono no dice nada: se le quita la mitad
  const line = new Float32Array(rows);
  for (let f = 0; f < TONES; f++) {
    for (let t = 0; t < rows; t++) line[t] = m[t * TONES + f];
    line.sort();
    const middle = (line[(rows - 1) >> 1] + line[rows >> 1]) / 4;
    for (let t = 0; t < rows; t++) m[t * TONES + f] -= middle;
  }
  let sum = 0;
  let square = 0;
  for (const v of m) {
    sum += v;
    square += v * v;
  }
  const mean = sum / m.length;
  const floor = mean + 0.3 * Math.sqrt(Math.max(0, square / m.length - mean * mean));

  const across = new Float32Array(m.length);
  const around = new Float32Array(m.length);
  const queue = new Int32Array(Math.max(rows, TONES));
  for (let t = 0; t < rows; t++) widest(m, across, t * TONES, 1, TONES, 8, queue);
  for (let f = 0; f < TONES; f++) widest(across, around, f, TONES, rows, 5, queue);

  const found: number[] = [];
  for (let i = 0; i < m.length; i++) if (m[i] === around[i] && m[i] > floor) found.push(i);
  found.sort((a, b) => m[b] - m[a]);
  const kept = found.slice(0, Math.floor((PER_SECOND * x.length) / RATE));
  return Uint32Array.from(kept, (i) => point(Math.floor(i / TONES), i % TONES)).sort();
}

/** las parejas de unos puntos: qué es cada una, y en qué columna empieza */
export function eachPair(peaks: Peaks, each: (pair: number, at: number) => void) {
  for (let i = 0; i < peaks.length; i++) {
    const t = peaks[i] >>> 9;
    const f = peaks[i] & 511;
    for (let j = i + 1; j <= i + FAN && j < peaks.length; j++) {
      const gap = (peaks[j] >>> 9) - t;
      const g = peaks[j] & 511;
      if (gap >= NEAR && gap < FAR && Math.abs(g - f) < APART) each((f * TONES + g) * FAR + gap, t);
    }
  }
}

/** el mismo sonido, `by` veces más rápido */
export function faster(x: Float32Array, by: number): Float32Array {
  if (by === 1) return x;
  const out = new Float32Array(Math.ceil((x.length - 1) / by));
  for (let i = 0; i < out.length; i++) {
    const at = i * by;
    const k = Math.floor(at);
    out[i] = x[k] + ((x[k + 1] ?? x[k]) - x[k]) * (at - k);
  }
  return out;
}

/**
 * De la frecuencia del micro a la de aquí, según va llegando. Antes de quitar
 * muestras hay que quitar los agudos que no caben, o vuelven como tonos falsos.
 */
export function downsampler(from: number): (x: Float32Array) => Float32Array {
  const ratio = from / RATE;
  if (ratio === 1) return (x) => x;
  const reach = Math.ceil(12 * Math.max(1, ratio));
  const cut = 0.92 / Math.max(1, ratio);
  const STEPS = 64;
  const width = reach * 2 + 1;
  // el filtro, ya calculado para 64 posiciones entre dos muestras
  const taps = new Float32Array((STEPS + 1) * width);
  for (let s = 0; s <= STEPS; s++) {
    let sum = 0;
    for (let k = 0; k < width; k++) {
      const d = k - reach - s / STEPS;
      const sinc = d === 0 ? 1 : Math.sin(Math.PI * d * cut) / (Math.PI * d * cut);
      const bell = Math.abs(d) > reach ? 0 : 0.5 + 0.5 * Math.cos((Math.PI * d) / reach);
      sum += taps[s * width + k] = sinc * bell;
    }
    for (let k = 0; k < width; k++) taps[s * width + k] /= sum;
  }
  let rest = new Float32Array(reach);
  let at = reach;
  return (x) => {
    const all = new Float32Array(rest.length + x.length);
    all.set(rest);
    all.set(x, rest.length);
    const out: number[] = [];
    for (; at + reach + 1 < all.length; at += ratio) {
      const k = Math.floor(at);
      const row = Math.round((at - k) * STEPS) * width;
      let v = 0;
      for (let i = 0; i < width; i++) v += all[k - reach + i] * taps[row + i];
      out.push(v);
    }
    const drop = Math.max(0, Math.min(all.length, Math.floor(at) - reach));
    rest = all.slice(drop);
    at -= drop;
    return Float32Array.from(out);
  };
}
