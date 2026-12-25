/**
 * Una cosa a la vez por clave: mientras la primera no termine, la segunda no
 * empieza y devuelve null.
 *
 * Es síncrono a propósito. Un `disabled` llega con el siguiente render, y dos
 * Intro seguidos caben de sobra antes: se guardaba dos veces, y la segunda
 * apuntaba «ya estaba aquí», con lo que «Deshacer» dejaba de quitar el disco.
 */
export function singleFlight<K>() {
  const busy = new Set<K>();
  return async <T>(key: K, fn: () => Promise<T>): Promise<T | null> => {
    if (busy.has(key)) return null;
    busy.add(key);
    try {
      return await fn();
    } finally {
      busy.delete(key);
    }
  };
}
