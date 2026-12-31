/**
 * Lo que has cambiado tú desde que se preguntó qué tenías marcado.
 *
 * El número de likes que se enseña es el del servidor más tu gesto (ver
 * `delta` en hooks/useListFlags). Un rack que se vuelve a leer después de darle
 * like ya trae ese gesto contado, y se sumaba dos veces: decía «2» y en la
 * lista de personas solo estabas tú. Al leer un rack se le resta lo de aquí.
 */
type Kind = "likes" | "saves";

const moved: Record<Kind, Map<string, number>> = { likes: new Map(), saves: new Map() };

/** el servidor ya lo ha apuntado */
export function countMove(kind: Kind, listId: string, on: boolean) {
  moved[kind].set(listId, (moved[kind].get(listId) ?? 0) + (on ? 1 : -1));
}

/** se ha vuelto a preguntar qué hay marcado: la cuenta empieza de cero */
export const forgetMoves = (kind: Kind) => moved[kind].clear();

/** el número del servidor, como era antes de tus cambios de esta visita */
export const withoutMoves = (kind: Kind, listId: string, n: number) =>
  Math.max(0, n - (moved[kind].get(listId) ?? 0));
