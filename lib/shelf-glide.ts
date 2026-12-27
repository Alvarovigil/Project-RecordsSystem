/**
 * El deslizamiento que lleva un disco al centro antes de abrirlo.
 *
 * Un muelle con amortiguación crítica: arranca suave, frena suave, no rebota y
 * tarda casi lo mismo desde el disco de al lado que desde la otra punta de la
 * pantalla. Se resuelve con la fórmula exacta, no a pasos: da el mismo
 * recorrido a 60 Hz, a 120 Hz o con un fotograma que llega tarde.
 */
const STIFF = 12;

/** a esta distancia (en discos) empieza a abrirse: el final del deslizamiento
 *  y el principio de la apertura son un solo gesto, sin parada en medio */
export const NEARLY = 0.12;
/** y a esta ya está en su sitio */
const THERE = 0.0005;

export type Motion = { at: number; speed: number };

export function glide({ at, speed }: Motion, target: number, seconds: number): Motion {
  const x = at - target;
  const c = speed + STIFF * x;
  const fade = Math.exp(-STIFF * seconds);
  const next = { at: target + (x + c * seconds) * fade, speed: (speed - STIFF * c * seconds) * fade };
  return Math.abs(next.at - target) < THERE ? { at: target, speed: 0 } : next;
}

/** milisegundos hasta que un disco a esa distancia, parado, empieza a abrirse */
export function glideMs(distance: number): number {
  const d = Math.abs(distance);
  if (d <= NEARLY) return 0;
  let low = 0;
  let high = 3;
  for (let i = 0; i < 30; i++) {
    const mid = (low + high) / 2;
    if (Math.abs(glide({ at: d, speed: 0 }, 0, mid).at) > NEARLY) low = mid;
    else high = mid;
  }
  return Math.round(high * 1000);
}

/** del disco `picked` al sitio que ocupa más cerca de `at` en una tira que se
 *  repite cada `every` (`Infinity`: no se repite) */
export function nearestSpot(picked: number, at: number, every: number): number {
  if (!Number.isFinite(every)) return picked;
  return picked + Math.round((at - picked) / every) * every;
}
