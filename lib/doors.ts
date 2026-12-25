/**
 * Las puertas de una colección: por género y por artista.
 *
 * Una estantería se recorre; una colección de cien discos además se busca. Lo
 * que se pregunta casi siempre es «¿qué tengo de rock?» o «¿qué tengo de
 * Rosalía?», y la respuesta ya está en los discos: aquí solo se cuenta.
 */
import type { Vinyl } from "@/lib/types";
import { artistSlug, cleanArtist } from "@/lib/artist";

/** El catálogo nombra los géneros en inglés; aquí se dicen en castellano. */
const GENRES: Record<string, string> = {
  Rock: "Rock",
  Electronic: "Electrónica",
  "Hip Hop": "Hip hop",
  Pop: "Pop",
  Jazz: "Jazz",
  "Funk / Soul": "Funk y soul",
  Classical: "Clásica",
  Latin: "Latina",
  Reggae: "Reggae",
  Blues: "Blues",
  "Folk, World, & Country": "Folk y country",
  "Stage & Screen": "Bandas sonoras",
  "Non-Music": "Otros sonidos",
  "Children's": "Infantil",
  "Brass & Military": "Bandas y marchas",
};

export function genreLabel(genre: string | null | undefined): string | null {
  const g = genre?.trim();
  if (!g) return null;
  return GENRES[g] ?? g;
}

/** los que existen en el catálogo, tal como él los escribe */
export const isCatalogueGenre = (genre: string) => Object.hasOwn(GENRES, genre);

export type Door = { key: string; label: string; count: number };

/** Los géneros de estos discos, del que más hay al que menos. */
export function genreDoors(vinilos: Vinyl[]): Door[] {
  const counts = new Map<string, number>();
  for (const v of vinilos) {
    const g = v.genre?.trim();
    if (g) counts.set(g, (counts.get(g) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([key, count]) => ({ key, label: genreLabel(key) ?? key, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "es"));
}

export type ArtistDoor = { slug: string; name: string; count: number; cover: Vinyl };

/** Los artistas de estos discos («Various» no es nadie), por número de discos y luego por nombre. */
export function artistDoors(vinilos: Vinyl[]): ArtistDoor[] {
  const by = new Map<string, ArtistDoor>();
  for (const v of vinilos) {
    const name = cleanArtist(v.artist ?? "");
    if (!name || /^various( artists)?$/i.test(name)) continue;
    const slug = artistSlug(name);
    const d = by.get(slug);
    if (d) d.count++;
    else by.set(slug, { slug, name, count: 1, cover: v });
  }
  return [...by.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "es"));
}

/** Los países, como los nombra el catálogo, en castellano. */
const COUNTRIES: Record<string, string> = {
  US: "EE. UU.",
  UK: "Reino Unido",
  Europe: "Europa",
  "UK & Europe": "Reino Unido y Europa",
  "USA & Canada": "EE. UU. y Canadá",
  "USA & Europe": "EE. UU. y Europa",
  Worldwide: "Mundial",
  Scandinavia: "Escandinavia",
  Spain: "España",
  Germany: "Alemania",
  France: "Francia",
  Italy: "Italia",
  Japan: "Japón",
  Canada: "Canadá",
  Mexico: "México",
  Brazil: "Brasil",
  Netherlands: "Países Bajos",
  Sweden: "Suecia",
  Norway: "Noruega",
  Denmark: "Dinamarca",
  Belgium: "Bélgica",
  Switzerland: "Suiza",
  Poland: "Polonia",
  Russia: "Rusia",
  Greece: "Grecia",
  Turkey: "Turquía",
  "South Korea": "Corea del Sur",
  "South Africa": "Sudáfrica",
  "New Zealand": "Nueva Zelanda",
  Ireland: "Irlanda",
  Finland: "Finlandia",
  Austria: "Austria",
  Portugal: "Portugal",
  Argentina: "Argentina",
  Australia: "Australia",
  Chile: "Chile",
  Colombia: "Colombia",
  Unknown: "País desconocido",
};

export function countryLabel(country: string | null | undefined): string | null {
  const c = country?.trim();
  if (!c) return null;
  if (COUNTRIES[c]) return COUNTRIES[c];
  // «UK, Europe & US»: varias tiradas en una, cada una por su nombre
  const parts = c.split(/\s*(?:,|&)\s*/).filter(Boolean);
  if (parts.length < 2 || !parts.every((p) => COUNTRIES[p])) return c;
  return parts.map((p) => COUNTRIES[p]).join(", ").replace(/, ([^,]+)$/, " y $1");
}
