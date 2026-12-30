/**
 * «Yo también lo quiero», mientras se entra.
 *
 * Quien lo pulsa sin cuenta sale a la portada. Si entra y vuelve a esta lista,
 * el disco se le guarda. Se recuerda en esta pestaña y no en la dirección: así un enlace no puede
 * apuntarle un disco a quien lo abra.
 */
const KEY = "rackr.quiero";
/** pasado esto, ya no se sabe si lo sigue queriendo */
const FRESH_MS = 30 * 60_000;

type Tab = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const tab = (): Tab | null => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

export function keepWant(code: string, slug: string, box = tab(), now = Date.now()) {
  try {
    box?.setItem(KEY, JSON.stringify({ code, slug, at: now }));
  } catch {
    /* sin sitio: se entra igual, y al volver el disco sigue ahí */
  }
}

/** el disco que se quería de esta lista, una sola vez */
export function takeWant(code: string, box = tab(), now = Date.now()): string | null {
  try {
    const kept = JSON.parse(box?.getItem(KEY) ?? "null");
    if (!kept) return null;
    if (kept.code === code || now - kept.at > FRESH_MS) box?.removeItem(KEY);
    return kept.code === code && now - kept.at <= FRESH_MS && typeof kept.slug === "string" ? kept.slug : null;
  } catch {
    return null;
  }
}

export function dropWant(box = tab()) {
  try {
    box?.removeItem(KEY);
  } catch {
    /* nada que soltar */
  }
}
