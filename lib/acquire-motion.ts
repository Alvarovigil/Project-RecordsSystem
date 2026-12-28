/**
 * «Ya lo tengo»: el movimiento de un deseo que pasa a la colección.
 *
 * Es la pareja de quitar un disco. Aquel se deshace; este da un paso adelante,
 * le cruza un brillo, sale un check y se va hacia arriba, entero. Los tiempos y
 * la curva están solo aquí: la estantería en 3D los lee en cada fotograma y la
 * cuadrícula y el teléfono, como animación del navegador.
 */
export const ACQUIRE = {
  /** entero, en ms */
  ms: 1000,
  /** el paso adelante */
  forward: 200,
  scale: 1.03,
  /** el brillo, de lado a lado */
  shine: { at: 80, ms: 520 },
  /** el check: sale, se dibuja y se aguanta hasta irse */
  check: { at: 180, ms: 240 },
  /** cuándo empieza a irse, y cuánto sube en partes de su lado */
  go: 620,
  rise: 0.3,
} as const;

/** el resto, al cerrar el hueco: la misma curva que la estantería */
export const CLOSE_GAP = { ms: 520, curve: "cubic-bezier(0.65, 0, 0.35, 1)" } as const;

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const out = (t: number) => 1 - (1 - t) ** 3;

/** cómo está el disco `t` ms después de pulsar. `up`: lo subido, en lados */
export function acquireAt(t: number, still = false) {
  const go = clamp((t - ACQUIRE.go) / (ACQUIRE.ms - ACQUIRE.go));
  return {
    scale: still ? 1 : 1 + (ACQUIRE.scale - 1) * out(clamp(t / ACQUIRE.forward)),
    up: still ? 0 : ACQUIRE.rise * inOut(go),
    opacity: 1 - inOut(go),
  };
}

/** lo mismo, en fotogramas para `element.animate` */
export function acquireFrames(still = false): Keyframe[] {
  const n = 25;
  return Array.from({ length: n + 1 }, (_, i) => {
    const { scale, up, opacity } = acquireAt((i / n) * ACQUIRE.ms, still);
    return { transform: `translateY(${(-up * 100).toFixed(2)}%) scale(${scale.toFixed(4)})`, opacity };
  });
}
