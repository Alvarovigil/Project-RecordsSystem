import { OFFICIAL_ID } from "./official";

/** @alvaro. Abre el panel y nada más: para el resto de Rackr es una cuenta cualquiera. */
const ALVARO_ID = "41febf9a-0555-4c6c-b920-3fcf67ef5d8f";

/**
 * Las cuentas que abren el panel de administración, por id y nunca por nombre,
 * que se puede cambiar y quedárselo otra persona. No es un secreto.
 *
 * Vale en el navegador y en el servidor. En el navegador solo decide a quién se
 * le enseña la entrada: quién pasa lo comprueba el servidor.
 */
export const PANEL_ACCOUNTS: readonly string[] = [OFFICIAL_ID, ALVARO_ID];

export const opensPanel = (id: string | null | undefined): boolean => !!id && PANEL_ACCOUNTS.includes(id);
