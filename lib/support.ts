/**
 * «Escríbenos»: lo que comparten el formulario, la entrada (`POST /api/support`)
 * y la bandeja del panel. La tabla es `support_tickets` (0039).
 */
export const SUPPORT_KINDS = ["problem", "question", "idea", "other"] as const;
export type SupportKind = (typeof SUPPORT_KINDS)[number];

export const SUPPORT_MAX = 2000;

/** Lo que manda el formulario. El navegador y la versión los pone el servidor. */
export type SupportRequest = {
  kind: SupportKind;
  message: string;
  context: {
    /** `location.pathname`. Lo que no haga falta se quita al llegar */
    path: string;
    /** `390x844` */
    viewport: string;
  };
};

/** Lo que se guarda en la columna `context`: puede faltar cualquiera. */
export type SupportContext = {
  path?: string;
  viewport?: string;
  browser?: string;
  system?: string;
  /** la que había publicada al escribir, no siempre la que tenía abierta */
  version?: string;
};
