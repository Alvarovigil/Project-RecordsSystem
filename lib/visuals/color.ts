import type { RGB } from "./types";

export const PAPER: RGB = [245, 243, 238];
export const INK: RGB = [10, 10, 10];
/** sin saber qué suena: negro y luz, ningún color */
export const NEUTRAL: RGB[] = [
  [168, 167, 164],
  [120, 119, 117],
  [84, 83, 82],
];
/** para las portadas en blanco y negro: brasa y anochecer */
const EMBER: RGB[] = [
  [240, 112, 32],
  [208, 38, 34],
  [116, 104, 176],
];

export const mix = (a: RGB, b: RGB, t: number) => a.map((v, i) => v + (b[i] - v) * t) as RGB;
export const light = (c: RGB) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
/** sube o baja la luz de un color hasta la que se pide, sin lavarlo */
export function at(c: RGB, target: number): RGB {
  const l = Math.max(light(c), 0.001);
  if (l > target) return mix([0, 0, 0], c, target / l);
  // primero todo lo que da de sí el propio color; el blanco, solo si no llega
  const full = Math.min(target / l, 255 / Math.max(...c, 1));
  const up = c.map((v) => v * full) as RGB;
  return mix(up, PAPER, Math.max(0, (target - light(up)) / Math.max(0.96 - light(up), 0.001)));
}

type HSV = [number, number, number];
export function toHsv([r, g, b]: RGB): HSV {
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  const h = d === 0 ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, max === 0 ? 0 : d / max, max / 255];
}
export function fromHsv([h, s, v]: HSV): RGB {
  const f = (n: number) => {
    const k = (n + (((h % 360) + 360) % 360) / 60) % 6;
    return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)));
  };
  return [f(5), f(3), f(1)];
}

/**
 * Los tres colores con los que se pinta un disco, de los píxeles de su portada.
 *
 * No los que más ocupan, que suelen ser un gris, sino los que se recuerdan: por
 * tonos, y pesando más lo vivo que lo grande. «Currents» es morada, pero es la
 * raya naranja lo que se ve de lejos. Se les sube la viveza, porque van a llenar
 * una pantalla a oscuras. Si solo hay un tono, sus vecinos completan el trío; si
 * no hay ninguno, la paleta de la casa.
 */
export function inksOf(pixels: ArrayLike<number>): RGB[] {
  const hues = Array.from({ length: 24 }, () => ({ w: 0, x: 0, y: 0, s: 0, v: 0 }));
  let all = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    all++;
    const [h, s, v] = toHsv([pixels[i], pixels[i + 1], pixels[i + 2]]);
    if (s < 0.2 || v < 0.16) continue;
    const w = s * s * v;
    const bin = hues[Math.floor(h / 15) % 24];
    const rad = (h * Math.PI) / 180;
    bin.w += w;
    bin.x += Math.cos(rad) * w;
    bin.y += Math.sin(rad) * w;
    bin.s += s * w;
    bin.v += v * w;
  }
  const far = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
  const picked: HSV[] = [];
  for (const b of hues.filter((b) => b.w > all * 0.003).sort((a, b) => b.w - a.w)) {
    const h = ((Math.atan2(b.y, b.x) * 180) / Math.PI + 360) % 360;
    if (picked.every((p) => far(p[0], h) > 32))
      picked.push([h, Math.min(0.92, (b.s / b.w) * 1.3 + 0.08), Math.max(0.62, b.v / b.w)]);
    if (picked.length === 3) break;
  }
  if (picked.length === 0) return EMBER;
  const [h, s, v] = picked[0];
  if (picked.length < 2) picked.push([h - 42, s, v]);
  if (picked.length < 3) picked.push([h + (far(picked[1][0], h + 38) > 25 ? 38 : -80), s * 0.8, v]);
  return picked.map(fromHsv);
}

/** los de una portada; las nuestras son de esta web y se dejan leer */
export async function inksFrom(src: string): Promise<RGB[]> {
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = src;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 40;
    const g = canvas.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, 40, 40);
    return inksOf(g.getImageData(0, 0, 40, 40).data);
  } catch {
    // no ha llegado: tampoco se ve, así que sin color
    return NEUTRAL;
  }
}

/**
 * Colores que cambian sin saltar. Cada visual saca los suyos de la portada; al
 * cambiar de disco, los de antes se van convirtiendo en los de ahora.
 */
export function settling(seconds = 0.9) {
  const held = new Map<string, RGB>();
  return (key: string, to: RGB, dt: number): RGB => {
    const from = held.get(key);
    const now = from ? mix(from, to, 1 - Math.exp(-dt / seconds)) : to;
    held.set(key, now);
    return now;
  };
}

/**
 * Cuánto hay que oscurecer la esquina del título para que se lea, de 0,45 a 1:
 * poco sobre una portada negra, todo sobre una blanca. `width`, la parte de la
 * ventana que ocupa el dibujo.
 */
export function cornerVeil(cover: HTMLImageElement | null, width = 1): number {
  if (!cover) return 0.45;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 12;
    const g = canvas.getContext("2d", { willReadFrequently: true })!;
    // el trozo de portada que cae detrás: la pantalla la recorta por el centro
    const { naturalWidth: w, naturalHeight: h } = cover;
    const wide = (innerWidth * width) / innerHeight;
    const across = Math.min(1, wide);
    const down = Math.min(1, 1 / wide);
    g.drawImage(cover, (w * (1 - across)) / 2, (h * (1 - down)) / 2, w * across * 0.6, h * down * 0.4, 0, 0, 12, 12);
    const px = g.getImageData(0, 0, 12, 12).data;
    const lights: number[] = [];
    for (let i = 0; i < px.length; i += 4) lights.push(light([px[i], px[i + 1], px[i + 2]]));
    lights.sort((a, b) => a - b);
    // manda lo claro: es donde se pierden las letras
    return Math.min(1, Math.max(0.45, (lights[Math.floor(lights.length * 0.8)] - 0.1) / 0.5));
  } catch {
    return 1;
  }
}
