/** «jazz » y «Jazz» son el mismo nombre para quien los lee. */
const plain = (name: string) => name.trim().replace(/\s+/g, " ").toLocaleLowerCase("es");

/**
 * ¿Hay ya un rack que se llama así? Se avisa y no se impide: dos «Jazz» se
 * pueden tener, lo que no se puede es no saber que se están haciendo dos.
 */
export function isTaken(name: string, taken: string[]): boolean {
  const mine = plain(name);
  return mine !== "" && taken.some((t) => plain(t) === mine);
}
