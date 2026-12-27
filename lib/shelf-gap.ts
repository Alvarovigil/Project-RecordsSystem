/**
 * El hueco que deja un disco al irse de la estantería.
 *
 * Al quitarlo de la lista, los demás ocuparían su sitio de golpe. Esto dice
 * cuántos sitios más allá estaba cada uno justo antes, para salir de ahí y
 * cerrar el hueco deslizándose.
 *
 * `from` es la distancia al centro en la lista nueva. En una tira que se
 * repite, el disco también se ha ido de cada vuelta: `every` es lo que mide
 * una (`Infinity`: no se repite). `tail`, si era el último y son los de su
 * izquierda los que se mueven.
 */
export function gapShift(from: number, every: number, tail = false): number {
  const laps = (n: number) => (Number.isFinite(every) ? Math.floor(n / every) : 0);
  if (tail) return from <= 0 ? -1 - laps(-from) : laps(from - 1);
  return from >= 0 ? 1 + laps(from) : 0 - laps(-from - 1);
}

/** dónde se queda la estantería al irse el disco `gone`, con `left` en la lista */
export function landing(gone: number, left: number, loops: boolean): { at: number; tail: boolean } {
  if (gone < left) return { at: gone, tail: false };
  return loops ? { at: 0, tail: false } : { at: Math.max(0, left - 1), tail: true };
}
