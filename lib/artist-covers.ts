/**
 * La portada oficial, grande, de los discos de un artista.
 *
 * Una sola consulta para toda su discografía, y fuera del presupuesto del
 * catálogo. Solo cuenta si coinciden el artista y el título enteros: ante la
 * duda, mejor la miniatura buena que la portada de otro disco.
 */
type Row = { artistName?: string; collectionName?: string; artworkUrl100?: string };

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    // el «+» se queda: «Motomami +» es otro disco
    .replace(/[^\p{L}\p{N}+]/gu, "");

/** «Guess - Single» y «Dont Smile At Me - EP» son el disco sin la coletilla */
const plain = (title: string) => norm(title.replace(/\s+-\s+(single|ep)$/i, ""));

export function coversByTitle(artist: string, rows: Row[]): (title: string) => string | undefined {
  const who = norm(artist);
  const found = new Map<string, string>();
  for (const r of rows) {
    if (!r.artworkUrl100 || !r.collectionName || norm(r.artistName ?? "") !== who) continue;
    const key = plain(r.collectionName);
    if (key && !found.has(key))
      found.set(key, r.artworkUrl100.replace(/\/\d+x\d+bb\./, "/600x600bb."));
  }
  return (title) => found.get(plain(title));
}

export async function bigCovers(artist: string) {
  const name = artist.replace(/\s*\(\d+\)\s*$/, "").trim();
  if (!name) return coversByTitle("", []);
  try {
    const r = await fetch(
      `https://itunes.apple.com/search?entity=album&attribute=artistTerm&limit=200&term=${encodeURIComponent(name)}`,
      { signal: AbortSignal.timeout(2500) },
    );
    return coversByTitle(name, r.ok ? ((await r.json()).results ?? []) : []);
  } catch {
    // es una mejora: sin ella la página sale igual, con lo que haya
    return coversByTitle(name, []);
  }
}
