/**
 * Las columnas de la cuadrícula de discos, para ella y para su esqueleto.
 *
 * Tantas como mantengan la funda en unos 200 px. En una página con medida
 * (un rack, un perfil) no se pasa de cinco: la columna ya no crece.
 */
/** `panel`: dentro de una columna estrecha, como los discos de una ficha */
export type GridWidth = "full" | "content" | "panel";

export const recordCols = (width: GridWidth = "full") =>
  width === "panel"
    ? "grid grid-cols-3 gap-x-3 gap-y-5"
    : `grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 md:gap-x-6 md:gap-y-10 lg:grid-cols-5 ${
    width === "full" ? "2xl:grid-cols-6 min-[1800px]:grid-cols-7" : ""
  }`;
