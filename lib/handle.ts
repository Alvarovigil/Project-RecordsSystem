/**
 * El @ de cada persona: cómo se escribe, cuándo vale y qué proponer si está
 * cogido.
 *
 * Lógica pura, sin red: la base de datos tiene la última palabra (citext único
 * y el check `^[a-z0-9_]{3,24}$`), y esto solo evita que alguien se entere de
 * las reglas al pulsar «Continuar».
 */

export const HANDLE_MIN = 3;
export const HANDLE_MAX = 24;
export const HANDLE_RULE = /^[a-z0-9_]{3,24}$/;

/**
 * Lo que se escribe, tal y como quedará.
 *
 * Minúsculas, sin tildes (á→a, ñ→n), espacios y guiones a «_», fuera lo demás,
 * y cortado a 24. No recorta los «_» del principio o del final: se normaliza
 * mientras se teclea, y «ana_» es el paso intermedio de «ana_b».
 */
export function normaliseHandle(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, HANDLE_MAX);
}

/** El @ que sale de un nombre: «Marta Gil» → marta_gil, «Jo» → jo_discos. Vacío si no tiene letras que valgan. */
export function handleFrom(name: string): string {
  const handle = normaliseHandle(name.trim()).replace(/^_+|_+$/g, "");
  if (!handle) return "";
  return handle.length < HANDLE_MIN ? `${handle}_discos` : handle;
}

export type HandleProblem = "empty" | "short" | "long" | "chars";

/** Qué le pasa a un @ ya normalizado; `null` si vale. */
export function handleProblem(handle: string): HandleProblem | null {
  if (!handle) return "empty";
  if (/[^a-z0-9_]/.test(handle)) return "chars";
  if (handle.length < HANDLE_MIN) return "short";
  if (handle.length > HANDLE_MAX) return "long";
  return null;
}

/** La regla, en una frase, para decirla debajo del campo. */
export function handleHint(problem: HandleProblem | null): string | null {
  switch (problem) {
    case "short":
      return "Mínimo 3 caracteres.";
    case "long":
      return "Máximo 24 caracteres.";
    case "chars":
    case "empty":
      return "De 3 a 24: letras, números y _.";
    default:
      return null;
  }
}

/** Un número de dos cifras estable para cada @ (10–99), sin azar. */
function twoDigits(base: string, salt: number): string {
  let h = 7 + salt * 31;
  for (const c of base) h = (h * 33 + c.charCodeAt(0)) % 9973;
  return String(10 + (h % 90));
}

/**
 * Alternativas a un @ cogido, por orden de preferencia.
 *
 * Todas cumplen la regla y ninguna repite el original. Si hace falta, la base
 * se recorta para que el sufijo quepa en 24. Quien llama comprueba cuál está
 * libre de verdad antes de enseñar ninguna.
 */
export function handleCandidates(handle: string, year = new Date().getFullYear()): string[] {
  const base = normaliseHandle(handle).replace(/^_+|_+$/g, "") || "vinilos";
  const fit = (suffix: string) => `${base.slice(0, HANDLE_MAX - suffix.length)}${suffix}`;
  const out = [
    fit(twoDigits(base, 0)),
    fit("_vinilos"),
    fit(String(year)),
    fit("_discos"),
    fit(`_${twoDigits(base, 1)}`),
    fit(String(year).slice(2)),
    fit("_rackr"),
    fit(twoDigits(base, 2)),
  ];
  const original = normaliseHandle(handle);
  return [...new Set(out)].filter((c) => c !== original && HANDLE_RULE.test(c));
}
