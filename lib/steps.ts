/** Pasar al disco de al lado sin cerrar la ficha. Sin uno de los dos, es un extremo. */
export type Steps = { prev: (() => void) | null; next: (() => void) | null };

/**
 * Los vecinos de un disco en la lista desde la que se ha abierto.
 *
 * Nada si no hay lista que recorrer: ni si el disco no está en ella, ni si es
 * el único. Así las flechas solo salen donde llevan a algún sitio.
 */
export function stepsIn<T extends { id: string | number }>(
  list: readonly T[] | null | undefined,
  id: T["id"] | null | undefined,
  go: (item: T) => void,
): Steps | undefined {
  if (!list || list.length < 2 || id === null || id === undefined) return undefined;
  const at = list.findIndex((x) => x.id === id);
  if (at < 0) return undefined;
  const to = (i: number) => (list[i] ? () => go(list[i]) : null);
  return { prev: to(at - 1), next: to(at + 1) };
}
