/**
 * Qué hacer con la ficha abierta cuando cambia la lista de detrás.
 *
 * La ficha cuelga de una funda de la estantería: si el disco ya no está en la
 * lista, no hay funda, y se quedaban en pantalla sus datos, sus botones y medio
 * vinilo, con el aviso de lista vacía encima.
 *
 * - `stay`: sigue en la lista, o aún no ha llegado a ella (cambio de edición)
 * - `close`: estaba y ha salido
 * - `aside`: nunca ha estado y no hay estantería; su ficha se abre aparte
 */
export function openRecordAfter(
  openId: string,
  list: readonly { id: string }[],
  /** el último disco abierto que sí se ha visto en la lista */
  seen: string | null,
): "stay" | "close" | "aside" {
  if (list.some((v) => v.id === openId)) return "stay";
  if (seen === openId) return "close";
  return list.length === 0 ? "aside" : "stay";
}
