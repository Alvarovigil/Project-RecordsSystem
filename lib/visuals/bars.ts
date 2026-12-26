import { at, mix } from "./color";
import type { MakeVisual, RGB } from "./types";

/**
 * Las barras, como una estantería vista desde arriba.
 *
 * Delante, lo que suena ahora. Detrás, lo que acaba de sonar: cada fila se
 * aleja, se encoge y se apaga, así que se ve el pasado inmediato de la canción
 * y no solo su instante. Cada barra es un lomo, con el canto iluminado y el
 * color de la portada.
 */

const ROWS = 16;
/** cada cuánto nace una fila, en segundos */
const ROW_EVERY = 0.075;

const along = (inks: RGB[], t: number) => {
  const x = Math.min(0.999, Math.max(0, t)) * (inks.length - 1);
  return mix(inks[Math.floor(x)], inks[Math.floor(x) + 1], x % 1);
};

function drawBars(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  /** filas de delante atrás; la primera es la viva */
  rows: Float32Array[],
  phase: number,
  inks: RGB[],
) {
  g.clearRect(0, 0, w, h);
  const n = rows[0].length;
  const base = h - 2;
  for (let r = rows.length - 1; r >= 0; r--) {
    const depth = r === 0 ? 0 : (r - 1 + phase) / (ROWS - 1);
    const scale = 1 - 0.34 * depth;
    const y = base - (1 - Math.pow(1 - depth, 1.5)) * h * 0.26;
    const tall = h * 0.56 * scale;
    const slot = (w * 1.02 * scale) / n;
    const x0 = (w - slot * n) / 2;
    const bar = Math.max(1.5, slot * 0.56);
    const front = r === 0;
    const alpha = front ? 1 : 0.5 * Math.pow(1 - depth, 1.6);
    if (alpha < 0.012) continue;
    for (let i = 0; i < n; i++) {
      const c = along(inks, i / (n - 1)).map(Math.round).join(" ");
      const bh = Math.max(front ? 2 : 0, rows[r][i] * tall);
      if (bh < 1) continue;
      const x = x0 + slot * i + (slot - bar) / 2;
      if (front) {
        const lit = g.createLinearGradient(0, y - bh, 0, y);
        lit.addColorStop(0, `rgb(${c} / 0.95)`);
        lit.addColorStop(1, `rgb(${c} / 0.28)`);
        // opaca por debajo: tapa las filas de atrás, como un lomo de verdad
        g.fillStyle = "#0a0a0a";
        g.fillRect(x, y - bh, bar, bh);
        g.fillStyle = lit;
      } else g.fillStyle = `rgb(${c} / ${alpha * 0.5})`;
      g.fillRect(x, y - bh, bar, bh);
      // el canto
      g.fillStyle = front ? "#f5f3ee" : `rgb(${c} / ${alpha})`;
      g.fillRect(x, y - bh, bar, front ? 2 : 1);
    }
  }
}

export const bars: MakeVisual = (canvas, calm) => {
  const g = canvas.getContext("2d")!;
  let w = 0;
  let h = 0;
  let born = 0;
  let rows: Float32Array[] = [];
  return {
    maxDpr: 2,
    resize(width, height, dpr) {
      w = width;
      h = height;
      rows = [new Float32Array(Math.max(36, Math.min(112, Math.round(w / 13))))];
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    },
    frame(s, inks) {
      const now = rows[0];
      for (let i = 0; i < now.length; i++) {
        const k = Math.round((i / (now.length - 1)) * (s.bars.length - 1));
        const rest = 0.02 + 0.016 * Math.sin(s.time * 1.1 + i * 0.32) * Math.sin(s.time * 0.43 + i * 0.07);
        now[i] = Math.max(s.bars[k], rest);
      }
      if (!calm) {
        born += s.dt;
        while (born >= ROW_EVERY) {
          born -= ROW_EVERY;
          rows.splice(1, 0, Float32Array.from(now));
          if (rows.length > ROWS) rows.length = ROWS;
        }
      }
      const lit = inks.map((c) => at(c, 0.46));
      drawBars(g, w, h, rows, born / ROW_EVERY, lit);
    },
    dispose() {},
  };
};
