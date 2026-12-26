import { at, settling } from "./color";
import type { MakeVisual } from "./types";

/**
 * Puntos: el sonido en una rejilla de puntos.
 *
 * Una pared de puntos apagados, y columnas que se encienden desde abajo. Todos
 * miden lo mismo y están a la misma distancia; lo único que cambia es la luz.
 * Blanco, y un solo color: el punto más alto de cada columna, que cae despacio.
 *
 * Va en un lienzo normal, sin tarjeta gráfica, así que es también el que se ve
 * cuando el navegador no puede con los demás.
 */
const PITCH = 18;
const PAPER = "245,243,238";

/**
 * La rejilla llega a los cuatro bordes, con puntos enteros y el mismo aire
 * alrededor. El paso va en píxeles enteros, para que todos los puntos salgan
 * idénticos: entre los que valen, el que deja los dos márgenes más iguales.
 */
export function gridOf(W: number, H: number, wanted: number) {
  const fit = (step: number) => {
    const cols = Math.max(1, Math.floor(W / step));
    const rows = Math.max(1, Math.floor(H / step));
    return { step, cols, rows, x: (W - (cols - 1) * step) / 2, y: (H - (rows - 1) * step) / 2 };
  };
  let best = fit(Math.max(4, Math.round(wanted)));
  const cost = (g: typeof best) => Math.abs(g.x - g.y) + Math.abs(g.step - wanted) * 0.12;
  for (let step = Math.max(4, Math.ceil(wanted * 0.8)); step <= wanted * 1.25; step++) {
    const grid = fit(step);
    if (cost(grid) < cost(best)) best = grid;
  }
  return best;
}

export const dots: MakeVisual = (canvas) => {
  const g = canvas.getContext("2d")!;
  const wall = document.createElement("canvas");
  const settle = settling();
  let cols = 0;
  let rows = 0;
  let step = PITCH;
  let left = 0;
  /** el centro de la fila de abajo */
  let foot = 0;
  let size = 0;
  let level = new Float32Array(0);
  let peak = new Float32Array(0);

  const dot = (c: CanvasRenderingContext2D, x: number, row: number, alpha: number) => {
    if (alpha < 0.01) return;
    c.globalAlpha = Math.min(1, alpha);
    c.beginPath();
    c.arc(left + x * step, foot - row * step, size, 0, Math.PI * 2);
    c.fill();
  };

  return {
    maxDpr: 2,
    resize(w, h, dpr) {
      const W = Math.round(w * dpr);
      const H = Math.round(h * dpr);
      const grid = gridOf(W, H, Math.max(PITCH, Math.min(26, w / 84)) * dpr);
      ({ step, cols, rows } = grid);
      size = step * 0.225;
      left = Math.round(grid.x);
      foot = H - Math.round(grid.y);
      // mientras se estrecha para dejar sitio al panel, las columnas no se apagan
      if (level.length !== cols) [level, peak] = [level, peak].map((was) => Float32Array.from({ length: cols }, (_, x) => was[Math.floor((x / cols) * was.length)] ?? 0));
      wall.width = W;
      wall.height = H;
      const c = wall.getContext("2d")!;
      c.fillStyle = `rgb(${PAPER})`;
      for (let y = 0; y < rows; y++) {
        // se apaga hacia arriba, donde va el título
        const dim = 0.13 * (1 - Math.min(1, Math.max(0, (y / rows - 0.42) / 0.5)) * 0.72);
        for (let x = 0; x < cols; x++) dot(c, x, y, dim);
      }
    },
    frame(s, inks) {
      g.globalAlpha = 1;
      g.fillStyle = "#0a0a0a";
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(wall, 0, 0);
      const tall = rows * 0.62;
      g.fillStyle = `rgb(${PAPER})`;
      for (let x = 0; x < cols; x++) {
        const a = (x / Math.max(1, cols - 1)) * (s.bars.length - 1);
        const k = Math.floor(a);
        const v = s.bars[k] + ((s.bars[k + 1] ?? s.bars[k]) - s.bars[k]) * (a - k);
        // lo que apenas suena no enciende nada: el vacío es parte del dibujo
        const to = Math.max(0, (v - 0.1) / 0.9) ** 1.35 * tall;
        level[x] += (to - level[x]) * (1 - Math.exp(-s.dt * (to > level[x] ? 16 : 5)));
        peak[x] = Math.max(level[x], peak[x] - s.dt * tall * (0.06 + (1 - peak[x] / tall) * 0.12));
        for (let y = 0; y < level[x]; y++) dot(g, x, y, Math.min(1, (level[x] - y) * 1.6) * 0.94);
      }
      const [r, gr, b] = settle("tint", at(inks[0], 0.5), s.dt);
      g.fillStyle = `rgb(${r},${gr},${b})`;
      for (let x = 0; x < cols; x++) {
        if (peak[x] < 0.6) continue;
        // entre un punto y el siguiente se funde, no salta
        const y = Math.floor(peak[x]);
        const t = Math.min(1, Math.max(0, (peak[x] - y - 0.3) / 0.4));
        const on = Math.min(1, peak[x] - 0.6);
        dot(g, x, y, (1 - t) * on);
        dot(g, x, y + 1, t * on);
      }
      g.globalAlpha = 1;
    },
    dispose: () => {},
  };
};
