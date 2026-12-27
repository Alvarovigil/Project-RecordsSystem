/**
 * Dónde va cada disco en el dibujo de la llegada.
 *
 * Solo cuentas: `[x, y, tamaño]` en partes del sitio que hay, desde el centro.
 * Las composiciones están puestas a mano, con tamaños muy distintos y sin que
 * dos bordes coincidan: repartidas a partes iguales parecen una cuadrícula.
 */
export type Layout = "ring" | "collage" | "grid" | "trio" | "aside" | "sleeve" | "you" | "page";

type Spot = [x: number, y: number, s: number];

const COLLAGE: Spot[][] = [
  [[0, 0, 0.52]],
  [[-0.14, -0.08, 0.44], [0.19, 0.13, 0.32]],
  [[-0.16, -0.1, 0.42], [0.2, -0.2, 0.26], [0.13, 0.17, 0.36]],
  [[-0.17, -0.15, 0.38], [0.19, -0.21, 0.26], [0.17, 0.12, 0.38], [-0.17, 0.2, 0.26]],
  [[-0.02, -0.02, 0.4], [-0.27, -0.23, 0.26], [0.27, -0.21, 0.3], [0.22, 0.24, 0.27], [-0.24, 0.23, 0.32]],
  [[-0.03, 0.01, 0.38], [-0.25, -0.25, 0.28], [0.18, -0.29, 0.24], [0.31, -0.02, 0.25], [0.18, 0.26, 0.32], [-0.23, 0.26, 0.26]],
  [[-0.02, 0.01, 0.4], [-0.21, -0.27, 0.29], [0.15, -0.32, 0.22], [0.31, -0.08, 0.26], [0.22, 0.26, 0.31], [-0.13, 0.33, 0.22], [-0.34, 0.09, 0.22]],
];
const TRIO: Spot[] = [[-0.13, -0.15, 0.46], [0.22, 0.05, 0.34], [-0.05, 0.25, 0.27]];
const ASIDE: Spot[] = [[0.15, -0.17, 0.4], [-0.21, 0.02, 0.32], [0.12, 0.23, 0.26]];
const PAGE: Spot[] = [[0.17, -0.02, 0.45], [-0.08, -0.02, 0.48], [0.25, -0.29, 0.24], [0.17, 0.3, 0.29], [-0.27, -0.31, 0.21], [-0.24, 0.29, 0.24]];

export function placeOf(
  layout: Layout,
  i: number,
  n: number,
  { w, h }: { w: number; h: number },
  { band = false, out = false }: { /** una franja ancha y baja, en el teléfono */ band?: boolean; out?: boolean } = {},
) {
  const unit = Math.min(w, h);
  // en una pantalla muy ancha o muy alta la composición no se estira con ella
  const spanX = Math.min(w, h * 1.15);
  const spanY = Math.min(h, w * 1.2);
  const spot = ([x, y, s]: Spot, z = n - i) => ({ x: x * spanX, y: y * spanY, s: s * unit, z, r: 0 });

  if (layout === "sleeve") {
    // el vinilo primero, por detrás: sale por la derecha o se guarda
    const s = unit * (band ? 0.84 : 0.5);
    const gap = out ? s * 0.24 : 0;
    return i === 0 ? { x: gap, y: 0, s: s * 0.96, z: 1, r: 0 } : { x: -gap, y: 0, s, z: 2, r: 0 };
  }
  if (layout === "you") return { x: 0, y: 0, s: unit * 0.74, z: 1, r: 0 };

  if (band) {
    // el tuyo no cabe entre los demás: en la franja van solo las fundas
    const at = layout === "page" ? i - 1 : i;
    const many = Math.min(layout === "page" ? 3 : 5, layout === "page" ? n - 1 : n);
    if (at < 0 || at >= many) return null;
    // la primera en el centro y las demás a un lado y a otro
    const side = Math.ceil(at / 2) * (at % 2 ? 1 : -1);
    const k = many % 2 ? side : side - 0.5;
    const far = Math.abs(k);
    const s = unit * 0.84 * (1 - far * 0.11);
    return { x: k * unit * 0.4, y: far * far * unit * 0.025, s, z: 10 - Math.round(far * 2), r: k * 5 };
  }

  if (layout === "grid") {
    const cols = Math.ceil(Math.sqrt(n));
    const rows = Math.ceil(n / cols);
    const cell = (unit * (n === 1 ? 0.46 : 0.78)) / cols;
    const s = cell * 0.94;
    // la última fila, centrada
    const inRow = Math.floor(i / cols) === rows - 1 ? n - cols * (rows - 1) : cols;
    return {
      x: ((i % cols) - (inRow - 1) / 2) * cell,
      y: (Math.floor(i / cols) - (rows - 1) / 2) * cell,
      s,
      z: i + 1,
      r: 0,
    };
  }
  if (layout === "trio") return i < 3 ? spot(TRIO[i]) : null;
  if (layout === "aside") return i < 3 ? spot(ASIDE[i]) : null;
  if (layout === "page") return i < PAGE.length ? spot(PAGE[i], i === 1 ? 6 : i === 0 ? 4 : 5) : null;
  const set = COLLAGE[Math.min(n, 7) - 1];
  // en la bienvenida la del centro va delante; con los gustos, la última elegida
  return i < 7 ? spot(set[i], layout === "ring" ? 8 - i : n - i) : null;
}
