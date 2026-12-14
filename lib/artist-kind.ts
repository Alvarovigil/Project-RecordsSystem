/**
 * Qué clase de disco es cada fila de la discografía de un artista.
 *
 * El catálogo no tiene un campo «tipo». Lo que sí tiene es el formato, como
 * una lista de descriptores — «Vinyl, LP, Album», «12", EP, Ltd», «File, MP3,
 * Single» —, y ahí van las palabras que importan: Album, EP, Single, Comp. En
 * la discografía de un artista los masters (el álbum, no una prensada) no
 * traen formato; la ruta se lo pide aparte a la búsqueda de masters, que sí
 * lo da, el de su edición principal.
 *
 * «Directo» no es un descriptor de formato en el catálogo: se lee del título
 * («Live Versions», «Live At…», «Daytrotter Session»), que es la única señal
 * que hay y que acierta casi siempre.
 *
 * Lo que no dice nada se queda sin tipo (`null`) y la página lo agrupa en
 * «Otros» — o, si no se ha podido clasificar nada, en una sola «Discografía».
 */
export type ReleaseKind = "album" | "ep" | "single" | "live" | "compilation";

/** en el orden en que se enseñan los carriles */
export const KIND_ORDER: ReleaseKind[] = ["album", "ep", "single", "live", "compilation"];

export const KIND_LABEL: Record<ReleaseKind, string> = {
  album: "Álbumes",
  ep: "EP",
  single: "Sencillos",
  live: "Directos",
  compilation: "Recopilatorios",
};

const LIVE_TITLE =
  /(\blive\b|\ben directo\b|\ben vivo\b|\bunplugged\b|\bdaytrotter\b|\bsessions?\b|\bconcert\b)/i;

/**
 * @param format el formato como lo da el catálogo: una cadena separada por
 *   comas o la lista de descriptores
 * @param title el título del disco, para los directos
 */
export function releaseKind(
  format: string | string[] | null | undefined,
  title = "",
): ReleaseKind | null {
  if (LIVE_TITLE.test(title)) return "live";

  const words = (Array.isArray(format) ? format.join(",") : (format ?? ""))
    .split(/[,+]/)
    // «2xLP», «3xFile»: el número de piezas no cambia qué clase de disco es
    .map((w) => w.trim().toLowerCase().replace(/^\d+\s*x\s*/, ""))
    .filter(Boolean);
  if (words.length === 0) return null;
  const has = (w: string) => words.includes(w);

  if (has("comp") || has("compilation")) return "compilation";
  if (has("album") || has("lp") || has("mini-album")) return has("mini-album") ? "ep" : "album";
  if (has("ep")) return "ep";
  if (has("single") || has("maxi-single") || has('7"')) return "single";
  // un 12" sin «LP» ni «Album» es casi siempre un maxi: un sencillo
  if (has('12"') || has('10"')) return "single";
  return null;
}
