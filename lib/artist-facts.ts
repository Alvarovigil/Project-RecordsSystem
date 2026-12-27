import { releaseKind } from "./artist-kind";

/**
 * Lo que el catálogo sabe de un artista y merece contarse: qué hace, qué disco
 * suyo tiene más gente, cuál es el más buscado y con quién toca.
 *
 * Nada de su biografía: viene en inglés y con el marcado del catálogo. Y «desde
 * qué año», solo en discografías pequeñas (albumsOf): en las grandes la primera
 * fecha no es fiable.
 */
export type ArtistFacts = {
  styles: string[];
  mostHad: { title: string; year: number | null; have?: number } | null;
  /** solo si no es el mismo */
  mostWanted: { title: string; year: number | null } | null;
  /** el segundo que más gente tiene */
  alsoHad?: { title: string; year: number | null } | null;
  /** del primero al último; solo si se conoce la discografía entera */
  albums?: Albums | null;
  /** los que siguen, o todos si ya no sigue nadie */
  members: { name: string; page: boolean }[];
  /** los grupos de alguien que también toca con otra gente */
  groups: { name: string; page: boolean }[];
};

export type Albums = {
  count: number;
  first: { title: string; year: number };
  last: { title: string; year: number };
};

/**
 * Del primer álbum al último.
 *
 * Solo con la discografía entera delante, y si nada sin clasificar es anterior
 * al primero: un «empezó con» equivocado se nota más que un dato que falta.
 */
function albumsOf(masters: MasterRow[], own: string): Albums | null {
  const rows = masters.map((m) => {
    const title = m.title!.slice(own.length);
    return { title, year: Number(m.year) || 0, kind: releaseKind(m.format, title) };
  });
  const albums = rows
    .filter((r) => r.kind === "album" && r.year)
    .sort((a, b) => a.year - b.year);
  if (albums.length < 2) return null;
  const first = albums[0];
  const last = albums[albums.length - 1];
  if (first.year === last.year || rows.some((r) => !r.kind && r.year && r.year < first.year)) return null;
  const of = (r: { title: string; year: number }) => ({ title: r.title, year: r.year });
  return { count: albums.length, first: of(first), last: of(last) };
}

export type MasterRow = {
  title?: string;
  year?: string | number;
  style?: string[];
  format?: string[];
  community?: { have?: number; want?: number };
};

type Named = { name?: string; active?: boolean };

/** los que tienen nombre en castellano; el resto se dice como en la tienda */
const STYLES: Record<string, string> = {
  "Alternative Rock": "rock alternativo",
  "Classic Rock": "rock clásico",
  "Pop Rock": "pop rock",
  "Hard Rock": "hard rock",
  "Psychedelic Rock": "rock psicodélico",
  "Prog Rock": "rock progresivo",
  "Symphonic Rock": "rock sinfónico",
  Experimental: "experimental",
  Abstract: "abstracto",
  Ballad: "baladas",
  Vocal: "vocal",
  Soundtrack: "bandas sonoras",
  Score: "bandas sonoras",
  Contemporary: "contemporánea",
  "Modern Classical": "clásica moderna",
  Romantic: "romanticismo",
  Baroque: "barroco",
  "Contemporary Jazz": "jazz contemporáneo",
  "Latin Jazz": "jazz latino",
  Minimal: "minimal",
};

/** «UK Garage» no pierde sus siglas; «Trip Hop» sí sus mayúsculas */
export const styleLabel = (s: string) =>
  STYLES[s] ?? s.split(" ").map((w) => (/^[A-Z&]{2,}$/.test(w) ? w : w.toLowerCase())).join(" ");

/** «Mike Smith (3)» es uno de varios: por su nombre se llegaría a otro */
const named = (list: Named[] | undefined) =>
  (list ?? [])
    .filter((m) => m.name)
    .map((m) => ({ name: m.name!.replace(/\s*\(\d+\)\s*$/, ""), page: !/\(\d+\)\s*$/.test(m.name!) }));

const most = (rows: MasterRow[], title: string) =>
  Math.max(...rows.filter((m) => m.title === title).map((m) => m.community?.have ?? 0));

export function artistFacts(
  /** tal como lo escribe el catálogo, con su número: es lo que separa homónimos */
  profile: { name?: string; members?: Named[]; groups?: Named[] },
  masters: MasterRow[],
  /** están todos, y no solo los cien primeros */
  whole = false,
): ArtistFacts {
  const own = `${profile.name ?? ""} - `;
  const theirs = profile.name ? masters.filter((m) => m.title?.startsWith(own)) : [];

  const top = (k: "have" | "want", but?: string) => {
    const best = theirs.reduce<MasterRow | null>(
      (a, m) => (m.title !== but && (m.community?.[k] ?? 0) > (a?.community?.[k] ?? 0) ? m : a),
      null,
    );
    // con cuatro gatos no es «el más» nada
    if (!best || theirs.length < 2 || (best.community?.[k] ?? 0) < 50) return null;
    return { title: best.title!.slice(own.length), year: Number(best.year) || null };
  };
  const mostHad = top("have");
  const wanted = top("want");
  const also = mostHad && top("have", own + mostHad.title);

  const counts = new Map<string, number>();
  for (const m of theirs) for (const s of new Set(m.style ?? [])) counts.set(s, (counts.get(s) ?? 0) + 1);
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const styles = ranked
    .slice(0, 2)
    .filter(([, n]) => n >= ranked[0][1] * 0.4)
    .map(([s]) => styleLabel(s));

  const active = (profile.members ?? []).filter((m) => m.active !== false);
  return {
    styles: [...new Set(styles)],
    mostHad: mostHad && { ...mostHad, have: most(theirs, own + mostHad.title) },
    alsoHad: also,
    albums: whole ? albumsOf(theirs, own) : null,
    mostWanted: wanted && wanted.title !== mostHad?.title ? wanted : null,
    members: named(active.length > 0 ? active : profile.members).slice(0, 12),
    groups: named(profile.groups).slice(0, 4),
  };
}
