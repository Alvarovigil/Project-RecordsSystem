/** tu lista de deseos, en la estantería */
export const WISHES_HREF = "/coleccion?lista=deseos";
/** a crear la cuenta, y a tu lista de deseos */
export const LIST_HREF = `/entrar?next=${encodeURIComponent(WISHES_HREF)}`;
