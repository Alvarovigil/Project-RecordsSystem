/**
 * Lo que se dice al volver de una acción. Va en la dirección (`hecho` o
 * `error`) como una palabra de esta lista, nunca como un texto que pintar.
 */
const DONE = {
  atendido: "Mensaje atendido.",
  "sin-atender": "El mensaje vuelve a estar sin atender.",
  resuelta: "Denuncia resuelta.",
  reabierta: "La denuncia vuelve a estar abierta.",
  verificada: "Cuenta verificada.",
  "sin-verificar": "Ya no está verificada.",
  suspendida: "Cuenta suspendida. Ya no puede entrar.",
  reactivada: "Cuenta reactivada. Ya puede volver a entrar.",
  "cuenta-borrada": "Cuenta borrada, con todo lo suyo.",
  "rack-oculto": "Rack oculto. Ahora es privado.",
  "rack-borrado": "Rack borrado.",
} as const;

// «no se ha podido confirmar» y no «no se ha hecho»: si la respuesta se perdió
// por el camino, puede que sí
const CHECK = "Mira cómo está antes de repetirlo.";
const FAILED = {
  mensaje: `No se ha podido confirmar el cambio del mensaje. ${CHECK}`,
  denuncia: `No se ha podido confirmar el cambio de la denuncia. ${CHECK}`,
  verificar: `No se ha podido confirmar el cambio de la verificación. ${CHECK}`,
  suspender: `No se ha podido confirmar la suspensión. ${CHECK}`,
  reactivar: `No se ha podido confirmar que la cuenta esté reactivada. ${CHECK}`,
  borrar: `No se ha podido confirmar que la cuenta se haya borrado. ${CHECK}`,
  nombre: "El nombre no coincide. No se ha borrado nada.",
  oficial: "La cuenta de Rackr Club no se puede suspender ni borrar. No se ha cambiado nada.",
  "ocultar-rack": `No se ha podido confirmar que el rack esté oculto. ${CHECK}`,
  "borrar-rack": `No se ha podido confirmar que el rack se haya borrado. ${CHECK}`,
  confirmar: "Falta confirmarlo. No se ha cambiado nada.",
} as const;

export type Result = { done: keyof typeof DONE } | { error: keyof typeof FAILED };

export function readNotice(get: (name: string) => unknown): { tone: "ok" | "error"; text: string } | null {
  const error = get("error");
  if (typeof error === "string" && Object.hasOwn(FAILED, error))
    return { tone: "error", text: FAILED[error as keyof typeof FAILED] };
  const done = get("hecho");
  if (typeof done === "string" && Object.hasOwn(DONE, done))
    return { tone: "ok", text: DONE[done as keyof typeof DONE] };
  return null;
}

/** La página de la que se venía, con el resultado puesto y sin el de la vez anterior. */
export function withResult(path: string, result: Result): string {
  const url = new URL(path, "http://panel.invalid");
  url.searchParams.delete("hecho");
  url.searchParams.delete("error");
  if ("done" in result) url.searchParams.set("hecho", result.done);
  else url.searchParams.set("error", result.error);
  return url.pathname + url.search;
}
