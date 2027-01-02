import { SUPPORT_MAX, type SupportKind, type SupportRequest } from "./support";

/**
 * Lo que alguien nos está escribiendo, mientras dura la visita.
 *
 * Vive fuera de la ventana: cerrarla a medias no pierde el texto, y el envío
 * sigue aunque se cierre. Es de quien lo escribe: con otra cuenta, en blanco.
 */
export type SupportDraft = {
  who: string | null;
  kind: SupportKind;
  text: string;
  state: "writing" | "sending" | "sent";
  error: string | null;
};

/** por caracteres, como los cuenta el servidor: un emoji es uno */
export const supportLength = (text: string) => [...text.trim()].length;

const EMPTY: SupportDraft = { who: null, kind: "problem", text: "", state: "writing", error: null };
let draft = EMPTY;
const listeners = new Set<() => void>();

const set = (next: SupportDraft) => {
  draft = next;
  listeners.forEach((fn) => fn());
};

export const readSupport = () => draft;
export const emptySupport = () => EMPTY;
export const watchSupport = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

/** al abrir la ventana: lo de otra cuenta no se enseña */
export function openSupport(who: string) {
  if (draft.who !== who) set({ ...EMPTY, who });
}

export function editSupport(change: Partial<Pick<SupportDraft, "kind" | "text">>) {
  if (draft.state === "writing") set({ ...draft, ...change, error: null });
}

/** ya se ha leído que llegó: la próxima vez, en blanco */
export function finishSupport() {
  if (draft.state === "sent") set({ ...EMPTY, who: draft.who });
}

/**
 * La pantalla desde la que se escribe, sin nada que abra lo de nadie: fuera los
 * parámetros y el código de los enlaces compartidos. En el teléfono se escribe
 * siempre desde Ajustes, así que ahí cuenta la pantalla de antes.
 */
export function supportPath(path: string, before: string | null = null): string {
  const at = path === "/ajustes" && before ? before : path;
  const clean = at.split(/[?#]/)[0] || "/";
  return (/^\/deseos(\/|$)/.test(clean) ? "/deseos" : clean).slice(0, 300);
}

/** Manda lo escrito. Dice si ha llegado; lo que ha fallado queda en `error`, y el texto, en su sitio. */
export async function sendSupport(context: SupportRequest["context"]): Promise<boolean> {
  const mine = draft;
  const message = mine.text.trim();
  if (mine.state !== "writing" || !message || supportLength(message) > SUPPORT_MAX) return false;
  set({ ...mine, state: "sending", error: null });
  const sending = draft;
  let error: string | null = null;
  try {
    const res = await fetch("/api/support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: mine.kind, message, context } satisfies SupportRequest),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
      error =
        typeof body?.error === "string" && body.error ? body.error : "No se ha enviado. Inténtalo otra vez en un momento.";
    }
  } catch (e) {
    error =
      e instanceof DOMException && e.name === "TimeoutError"
        ? "Está tardando demasiado y no sabemos si ha llegado. Puedes enviarlo otra vez."
        : "No se ha enviado: parece que no hay conexión. Inténtalo otra vez.";
  }
  // mientras tanto ha entrado otra cuenta: este borrador ya no es el suyo
  if (draft === sending) set(error ? { ...sending, state: "writing", error } : { ...sending, text: "", state: "sent" });
  return error === null;
}
