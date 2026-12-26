/**
 * Lo que se teclea mientras el buscador todavía no está.
 *
 * Escribir en la nada abre el buscador. Si su campo ya existe, basta con
 * enfocarlo y el navegador mete la tecla él solo. Pero desde Actividad hay que
 * cambiar de pantalla, y quien escribe no espera: esas letras se guardan aquí
 * y el campo las recoge al llegar.
 */

/** ¿esta tecla empieza una palabra? Letras, cifras y las tildes (tecla muerta) */
export function startsTyping(e: {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
}): boolean {
  if (e.metaKey || e.ctrlKey || e.altKey) return false;
  return e.key === "Dead" || /^[\p{L}\p{N}]$/u.test(e.key);
}

/** lo escrito hasta ahora más una tecla; null si la tecla lo anula */
export function typed(sofar: string, key: string): string | null {
  if (key === "Escape") return null;
  if (key === "Backspace") return [...sofar].slice(0, -1).join("");
  return [...key].length === 1 ? sofar + key : sofar;
}

/** si el campo no llega en este rato, lo escrito ya no es de nadie */
const PATIENCE = 8000;

let buffer = "";
let stop: (() => void) | null = null;

export function holdTyping(first: string) {
  stop?.();
  buffer = typed("", first) ?? "";
  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const next = typed(buffer, e.key);
    if (next === null) return void takeTyping();
    if (next !== buffer) e.preventDefault();
    buffer = next;
  };
  const timer = setTimeout(takeTyping, PATIENCE);
  window.addEventListener("keydown", onKey, true);
  stop = () => {
    clearTimeout(timer);
    window.removeEventListener("keydown", onKey, true);
  };
}

/** recoge lo guardado (o nada) y deja de escuchar */
export function takeTyping(): string {
  stop?.();
  stop = null;
  const held = buffer;
  buffer = "";
  return held;
}
