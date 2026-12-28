import type { CatalogueItem } from "@/components/CatalogueSheet";
import type { Vinyl } from "@/lib/types";

/**
 * Un disco del catálogo, con la forma que entiende el reproductor.
 *
 * Todavía no es de nadie, así que no tiene fragmento guardado: se busca al
 * pulsar, como el de cualquier disco que no lo tenga (lib/record-sound).
 */
const MARK = "catalogo:";
export const catalogueId = (id: number) => `${MARK}${id}`;

export function catalogueSound(item: CatalogueItem, artist: string, title: string): Vinyl {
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
    previewUrl: null,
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
