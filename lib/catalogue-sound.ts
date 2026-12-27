import type { CatalogueItem } from "@/components/CatalogueSheet";
import type { Vinyl } from "@/lib/types";

/**
 * Un disco del catálogo, con la forma que entiende el reproductor.
 *
 * Todavía no es de nadie, así que no tiene fragmento guardado: su dirección lo
 * busca en el servidor al pulsar. Es una dirección y no una consulta previa
 * para que el sonido arranque con el mismo toque; esperando a una respuesta,
 * el iPhone ya no lo deja sonar.
 */
const MARK = "catalogo:";
export const catalogueId = (id: number) => `${MARK}${id}`;

export function catalogueSound(item: CatalogueItem, artist: string, title: string): Vinyl {
  const q = new URLSearchParams({ artist, album: title, listen: "1" });
  return {
    id: catalogueId(item.id),
    title,
    artist,
    year: item.year ?? 0,
    genre: item.genre ?? "",
    label: item.label ?? "",
    country: item.country ?? "",
    palette: ["#888", "#666", "#444", "#222", "#000"],
    discogsId: item.id,
    cover: item.cover_image ?? item.thumb ?? null,
    previewUrl: `/api/preview/album?${q}`,
    tracklist: [],
  };
}

export const isCatalogueSound = (v: Vinyl) => v.id.startsWith(MARK);

/** de vuelta: lo que la ficha del catálogo sabe enseñar */
export const itemOfSound = (v: Vinyl): CatalogueItem => ({
  id: v.discogsId ?? 0,
  title: `${v.artist} - ${v.album ?? v.title}`,
  year: v.year || undefined,
  genre: v.genre || undefined,
  cover_image: v.cover ?? undefined,
  album: true,
});
