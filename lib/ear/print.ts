/** Las cuentas del oído: la fuerza de cada tono, y pasar de una frecuencia a otra. */

export const RATE = 11025;
const SIZE = 1024;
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

/**
 * De la frecuencia del micro a otra menor, según va llegando. Antes de quitar
 * muestras hay que quitar los agudos que no caben, o vuelven como tonos falsos.
 */
export function downsampler(from: number, to: number): (x: Float32Array) => Float32Array {
  const ratio = from / to;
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
