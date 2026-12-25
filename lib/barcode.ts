/**
 * El código de barras de una funda, siempre escrito igual.
 *
 * El mismo código se lee de dos maneras: 0075992731324 (13 cifras, lo que pone
 * en la funda europea) y 075992731324 (12, lo que devuelve el lector). Son el
 * mismo disco: sin esto entraba dos veces en la bandeja.
 */
export function cleanBarcode(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  return digits.length === 13 && digits.startsWith("0") ? digits.slice(1) : digits;
}

/** qué le pasa a un código escrito a mano, antes de preguntar por él */
export function barcodeLength(raw: string): "short" | "long" | "ok" {
  const n = raw.replace(/\D/g, "").length;
  return n < 8 ? "short" : n > 13 ? "long" : "ok";
}
