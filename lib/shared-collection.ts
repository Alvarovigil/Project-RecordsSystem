/**
 * Lo que se dice de una colección que se comparte.
 *
 * Compartida, la colección es una sola y de todos: nadie es su dueño, y por eso
 * aquí no hay «lo creó» ni «quien lo edita». Los nombres se dicen siempre igual,
 * en la cabecera, en su fila y en las preguntas.
 */
type Named = { displayName: string };

/** «Marta», «Marta y Teo», «Marta y 2 más» */
export function namesOf(people: readonly Named[]): string {
  const [first, second] = people;
  if (!first) return "";
  if (!second) return first.displayName;
  return people.length === 2
    ? `${first.displayName} y ${second.displayName}`
    : `${first.displayName} y ${people.length - 1} más`;
}

/** la cola de quien pregunta si sale un disco: sin compartir, nada */
export const alsoGoneFor = (people: readonly Named[] | undefined): string =>
  people?.length ? ` La colección es compartida: también se quita para ${namesOf(people)}.` : "";

/** qué le queda a cada uno al dejar de compartirla */
export function afterSharing(people: readonly Named[]): string {
  const yours = "Te quedas con los discos que tenías y con los que has añadido.";
  if (people.length > 1) return `${yours} ${namesOf(people)} siguen con la suya. No se pierde ninguno.`;
  return `${yours} ${namesOf(people) || "La otra persona"} se queda con los suyos. No se pierde ninguno.`;
}
