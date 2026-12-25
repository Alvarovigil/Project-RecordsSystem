/**
 * Un disco contado en una línea a quien no lo ha abierto: el título de la
 * pestaña, el resultado del buscador y la tarjeta de su enlace.
 *
 * El catálogo trae marcas suyas que fuera de una ficha son ruido: «Argo (6)»
 * es el sexto sello con ese nombre, «Not On Label» es que no hay sello y
 * «Various» es una palabra en inglés para «varios artistas».
 */
type Told = { title: string; artist: string; year?: number | null; label?: string | null };

const NUMBER = /\s*\(\d+\)\s*$/;

export function labelText(label: string | null | undefined): string | null {
  const clean = (label ?? "").replace(NUMBER, "").trim();
  return !clean || /^not on label\b/i.test(clean) ? null : clean;
}

export function artistText(artist: string): string {
  const clean = artist.replace(NUMBER, "").trim();
  return /^various( artists)?$/i.test(clean) ? "Varios artistas" : clean;
}

export function recordSentence(r: Told): string {
  const who = artistText(r.artist);
  const facts = [r.year || null, labelText(r.label)].filter(Boolean).join(", ");
  const by = who === "Varios artistas" ? "varios artistas" : who;
  return `${r.title}, de ${by}, en vinilo${facts ? ` (${facts})` : ""}. Mira la ficha en Rackr Club.`;
}
