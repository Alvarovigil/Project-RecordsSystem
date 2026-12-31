/**
 * La dirección de cada lista de tu estantería.
 *
 *   /coleccion               tu colección, siempre
 *   /coleccion/deseos        tu lista de deseos
 *   /coleccion/para-bailar   un rack tuyo
 *   /coleccion/leo/prueba    el de otra persona, guardado o compartido contigo
 *
 * El nombre corto es el de la dirección pública (`/u/…`), así que cambiar el
 * nombre de un rack no rompe los enlaces. Cuando no basta para saber cuál es
 * (dos iguales, o uno que se llama «Deseos»), va el identificador, que también
 * se entiende siempre al entrar.
 *
 * Solo la cuenta, sin pantalla: quien la usa es `hooks/useShelfPlace.ts`.
 */
import type { List } from "@/lib/data/types";

export const SHELF_HREF = "/coleccion";
const WISHES = "deseos";
export const WISHES_HREF = `${SHELF_HREF}/${WISHES}`;
/** los enlaces de antes: `/coleccion?lista=<id>` */
export const LIST_PARAM = "lista";

type Mine = Pick<List, "id" | "kind" | "slug" | "sharedBy">;
type Kept = Pick<List, "id" | "slug"> & { owner: { username: string } };

/** Lo que pide una dirección. `path` vacío es la colección. */
export type Place = { path: string; id?: string };

export const isShelf = (pathname: string) => pathname === SHELF_HREF || pathname.startsWith(`${SHELF_HREF}/`);

const plain = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** @param asked el id (o «deseos») de `?lista=` o `?editar=`, que manda sobre la ruta */
export function placeIn(pathname: string, asked?: string | null): Place {
  if (asked) return asked === WISHES ? { path: WISHES } : { path: asked, id: asked };
  if (!isShelf(pathname)) return { path: "" };
  return { path: pathname.slice(SHELF_HREF.length).split("/").filter(Boolean).map(plain).join("/") };
}

const own = (l: Mine) => !l.sharedBy;
const collectionOf = <M extends Mine>(mine: M[]) => mine.find((l) => own(l) && l.kind === "collection");
/** el rack tuyo que se queda con el nombre corto: el primero */
const bySlug = <M extends Mine>(mine: M[], slug: string) =>
  slug === WISHES ? undefined : mine.find((l) => own(l) && l.kind === "custom" && l.slug === slug);

export function addressOf(list: Mine | Kept, mine: Mine[]): string {
  const at = (...parts: string[]) => [SHELF_HREF, ...parts.map(encodeURIComponent)].join("/");
  if ("owner" in list) return list.slug ? at(list.owner.username, list.slug) : at(list.id);
  if (list.sharedBy) return list.slug ? at(list.sharedBy.username, list.slug) : at(list.id);
  if (list.kind === "collection") return SHELF_HREF;
  if (list.kind === "wishlist") return WISHES_HREF;
  return list.slug && bySlug(mine, list.slug)?.id === list.id ? at(list.slug) : at(list.id);
}

/** Qué lista es, entre las tuyas y las que guardas; null si no está. */
export function findPlace<M extends Mine, K extends Kept>(
  place: Place,
  mine: M[],
  kept: K[],
): { mine: M; kept?: undefined } | { kept: K; mine?: undefined } | null {
  const pick = (m: M | undefined, k?: K) => (m ? { mine: m } : k ? { kept: k } : null);
  if (place.id) {
    const id = place.id;
    const found = pick(mine.find((l) => l.id === id), kept.find((l) => l.id === id));
    if (found) return found;
  }
  if (!place.path) return pick(collectionOf(mine));
  if (place.path === WISHES) return pick(mine.find((l) => own(l) && l.kind === "wishlist"));
  const [first, slug] = place.path.split("/");
  if (slug !== undefined)
    return pick(
      mine.find((l) => l.sharedBy?.username === first && l.slug === slug),
      kept.find((l) => l.owner.username === first && l.slug === slug),
    );
  return pick(bySlug(mine, first) ?? mine.find((l) => l.id === first), kept.find((l) => l.id === first));
}
