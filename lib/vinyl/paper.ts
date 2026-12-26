import { at, light, mix, PAPER } from "@/lib/visuals/color";
import type { RGB } from "@/lib/visuals/types";
import type { Print } from "./print";

/**
 * La galleta: el papel redondo del centro.
 *
 * Si hay foto de la suya, esa, recortada al círculo y centrada en el agujero.
 * Si no, una compuesta con lo que se sabe de la edición: sello, referencia,
 * artista, título, cara y canciones. No imita el logotipo de nadie, pero lleva
 * lo mismo que una de verdad y en el mismo sitio.
 */
export type LabelPhoto = { image: HTMLImageElement; x: number; y: number; r: number };
export type Paper = { photo?: LabelPhoto | null; print: Print; inks: RGB[]; seed: number };

/** el agujero, en partes de la galleta: 7,2 mm de 100 */
export const HOLE = 0.072;

const css = ([r, g, b]: RGB, a = 1) => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;

export function paintLabel(g: CanvasRenderingContext2D, x: number, y: number, r: number, paper: Paper) {
  g.save();
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.clip();
  g.translate(x, y);
  if (paper.photo) {
    const { image, r: own } = paper.photo;
    const { naturalWidth: w, naturalHeight: h } = image;
    // un pelo por dentro: la foto trae el borde de lo que tenía debajo
    const k = r / (own * Math.min(w, h) * 0.985);
    g.imageSmoothingQuality = "high";
    g.drawImage(image, -paper.photo.x * w * k, -paper.photo.y * h * k, w * k, h * k);
  } else compose(g, r, paper);
  g.restore();
}

/** la parte del lienzo que ocupa: alrededor queda aire, para que el canto salga limpio */
export const SPAN = 0.96;

/** solo la galleta, con su agujero, en un lienzo a su medida */
export function labelCanvas(px: number, paper: Paper): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = px;
  const g = canvas.getContext("2d")!;
  const r = (px / 2) * SPAN;
  paintLabel(g, px / 2, px / 2, r, paper);
  g.globalCompositeOperation = "destination-out";
  g.beginPath();
  g.arc(px / 2, px / 2, r * HOLE, 0, Math.PI * 2);
  g.fill();
  return canvas;
}

/** tres composiciones de las de siempre; a cada disco le toca siempre la misma */
function compose(g: CanvasRenderingContext2D, r: number, { print, inks, seed }: Paper) {
  const [paper, second = paper] = inks;
  const layout = seed % 3;
  const lit = light(paper) > 0.42;
  const ink: RGB = lit ? [14, 13, 12] : PAPER;
  // la banda de arriba, o un aro: el segundo color, a distancia del primero
  const band = Math.abs(light(second) - light(paper)) > 0.16 ? second : at(second, lit ? 0.16 : 0.66);
  const onBand: RGB = light(band) > 0.42 ? [14, 13, 12] : PAPER;
  g.fillStyle = css(paper);
  g.fillRect(-r, -r, r * 2, r * 2);
  // una en blanco va sin adornos
  const plain = !print.title && !print.artist;
  if (plain) {
    // solo el papel
  } else if (layout === 0) {
    g.fillStyle = css(band);
    g.fillRect(-r, -r, r * 2, r * 0.52);
  } else if (layout === 1) {
    g.lineWidth = r * 0.09;
    g.strokeStyle = css(band);
    g.beginPath();
    g.arc(0, 0, r * 0.955, 0, Math.PI * 2);
    g.stroke();
  } else {
    g.fillStyle = css(mix(paper, band, 0.9));
    g.fillRect(-r, -r * 0.1, r * 2, r * 0.2);
  }

  const face = getComputedStyle(document.body).fontFamily || "sans-serif";
  const font = (size: number, weight: number) => (g.font = `${weight} ${size}px ${face}`);
  /** lo ancho que es el papel a esa altura */
  const room = (y: number) => 2 * Math.sqrt(Math.max(0, (r * 0.9) ** 2 - y * y));
  const say = (
    text: string | null | undefined,
    y: number,
    size: number,
    { weight = 400, tint = ink, alpha = 1, x = 0, align = "center" as CanvasTextAlign, width = room(Math.abs(y) + size * r * 0.4) } = {},
  ) => {
    if (!text) return;
    let s = size * r;
    font(s, weight);
    const wide = g.measureText(text).width;
    if (wide > width) font((s = Math.max(s * 0.66, (s * width) / wide)), weight);
    let short = text;
    while (short.length > 3 && g.measureText(short === text ? text : `${short}…`).width > width) short = short.slice(0, -1);
    g.fillStyle = css(tint, alpha);
    g.textAlign = align;
    g.textBaseline = "alphabetic";
    g.fillText(short === text ? text : `${short.trimEnd()}…`, x, y);
  };

  // el sello, arriba; si no se sabe, su sitio lo ocupa el artista
  const top = print.label || print.artist;
  const by = print.label ? print.artist : null;
  say(top.toUpperCase(), -0.6 * r, 0.088, { weight: 600, tint: layout === 0 ? onBand : ink });
  say(print.title, -0.29 * r, 0.155, { weight: 600 });
  say(by, -0.165 * r, 0.088);

  // a los lados del agujero: la cara y la referencia
  const tint = layout === 2 ? onBand : ink;
  const beside = r * 0.62;
  const middle = 0.035 * r;
  say(print.side ? `Cara ${print.side}` : null, middle, 0.1, { weight: 600, tint, x: -r * 0.52, width: beside });
  const ref = [print.catno, print.year ? String(print.year) : null].filter(Boolean) as string[];
  if (ref.length === 1 || layout === 2) say(ref.join(" · "), middle, 0.068, { tint, x: r * 0.52, width: beside });
  else ref.forEach((t, i) => say(t, middle + (i - 0.35) * 0.085 * r, 0.068, { tint, x: r * 0.52, width: beside }));

  /* las canciones de esa cara. En una galleta de cuatro dedos no se leen, pero
     se ve que están: por debajo de eso serían ruido */
  const songs = r > 40 ? print.songs ?? [] : [];
  const step = Math.min(0.1, 0.58 / Math.max(songs.length, 1));
  if (step < 0.045) return;
  songs.forEach((song, i) =>
    say(songs.length > 1 ? `${i + 1}. ${song}` : song, (0.27 + i * step) * r, Math.min(0.074, step * 0.78), { alpha: 0.88 }),
  );
}

/**
 * De qué color es el papel de una galleta que no hemos visto: del tono del
 * vinilo si es de color, y si no, de los de la portada. Sobre un vinilo rojo, un
 * rojo que se distinga de él.
 */
export function paperInks(cover: RGB[], vinyl: RGB | null): RGB[] {
  // los de la portada vienen subidos de viveza para una pantalla a oscuras
  const soft = cover.slice(0, 2).map((c) => c.map((v) => v * 0.86 + 14) as RGB);
  if (!vinyl) return soft;
  return [at(vinyl, light(vinyl) > 0.4 ? 0.13 : 0.68), soft[0]];
}
