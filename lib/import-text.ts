import type { ImportPreview, ImportStatus, ImportTarget } from "@/lib/data/types";

const num = (n: number) => n.toLocaleString("es-ES");
const discos = (n: number) => `${num(n)} ${n === 1 ? "disco" : "discos"}`;

export const incoming = (p: ImportPreview) => p.ready + p.toFetch;

/** el botón de la vista previa: dice exactamente cuántos van a entrar */
export const startLabel = (p: ImportPreview) => `Traer ${discos(incoming(p))}`;

/** las cuentas de la vista previa, sin las que son cero (salvo la primera) */
export function previewRows(
  p: ImportPreview,
  target: ImportTarget,
  file: { notVinyl: number; skipped: number },
): { label: string; n: number }[] {
  return [
    { label: "Van a entrar", n: incoming(p) },
    { label: "Estaban en tus deseos", n: p.fromWishlist },
    { label: target === "collection" ? "Ya los tienes" : "Ya los tienes o los quieres", n: p.already },
    { label: "No son vinilo", n: file.notVinyl },
    { label: "Repetidos o sin identificar", n: file.skipped },
  ].filter((r, i) => i === 0 || r.n > 0);
}

/** cuánto va a tardar, dicho como se diría */
export function timeText(minutes: number): string {
  if (minutes <= 0) return "Es al momento.";
  if (minutes === 1) return "Tardará un minuto, más o menos.";
  if (minutes < 60) return `Tardará unos ${minutes} minutos.`;
  const h = Math.round(minutes / 60);
  return h === 1 ? "Tardará una hora, más o menos." : `Tardará unas ${h} horas.`;
}

/** cómo acabó, en una frase */
export function doneText(s: ImportStatus): string {
  const parts = [
    s.added === 0 ? "No ha entrado ninguno" : s.added === 1 ? "Ha entrado 1 disco" : `Han entrado ${discos(s.added)}`,
  ];
  if (s.already > 0) parts.push(`${num(s.already)} ya ${s.already === 1 ? "estaba" : "estaban"}`);
  if (s.notVinyl > 0) parts.push(`${num(s.notVinyl)} no ${s.notVinyl === 1 ? "era" : "eran"} vinilo`);
  if (s.failed > 0) parts.push(`${num(s.failed)} no se ${s.failed === 1 ? "ha" : "han"} encontrado`);
  const left = s.pending === 0 ? "" : s.pending === 1 ? " Queda 1 sin traer." : ` Quedan ${num(s.pending)} sin traer.`;
  return `${parts.join(", ")}.${left}`;
}

/** antes de parar: lo que se queda fuera y cómo se trae después */
export function stopText(s: ImportStatus): string {
  const stay = "Los que ya han entrado se quedan.";
  if (s.pending === 0) return stay;
  const one = s.pending === 1;
  return `${one ? "Falta" : "Faltan"} ${discos(s.pending)} por traer. ${stay} Para ${one ? "traerlo" : "traer el resto"} tendrás que elegir el archivo otra vez.`;
}

/** `hiddenWishes`: eran deseos y su rack es privado; deshacer no lo vuelve a enseñar */
export function undoneText({ removed, kept }: { removed: number; kept: number }, hiddenWishes = false): string {
  const tail = hiddenWishes ? " Tus deseos siguen siendo privados." : "";
  const out = removed === 1 ? "Ha salido 1 disco" : `Han salido ${discos(removed)}`;
  if (kept === 0) return `${out}.${tail}`;
  return `${out}. ${kept === 1 ? "1 se queda, porque ya lo has usado" : `${num(kept)} se quedan, porque ya los has usado`}.${tail}`;
}

/** por dónde va, para la fila de Ajustes */
export const progressText = (s: ImportStatus) => `${num(s.total - s.pending)} de ${num(s.total)}`;
