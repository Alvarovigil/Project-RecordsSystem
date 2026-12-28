/**
 * «Sonando» y «Buscar por sonido», escondidos en producción hasta afinarlos.
 *
 * En desarrollo siguen, para poder trabajar en ellos. Para volver a enseñarlos
 * a todo el mundo basta con poner esto a `true`.
 */
export const LISTENING = process.env.NODE_ENV !== "production";
