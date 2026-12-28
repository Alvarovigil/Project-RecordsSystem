import { ANNIVERSARIES, SOUNDS, anniversaryYear, type Sound } from "@/lib/catalogue-picks";
import { countryLabel, genreLabel } from "@/lib/doors";

/**
 * El repertorio de secciones que Explorar puede sacar del catálogo.
 *
 * Es una lista cerrada, y la ruta solo contesta a lo que está aquí: así cada
 * consulta se comparte entre todos y se guarda una semana. Nunca hay una por
 * persona; lo personal es cuáles se eligen y qué discos de cada una se enseñan.
 */
export type CatalogueSection = {
  id: string;
  /** lo que se le pide a /api/discogs/trending */
  query: string;
  title: string;
  note: string;
  kind: "sound" | "decade" | "country" | "label" | "anniversary" | "rare" | "wanted";
  genres: string[];
  decade?: number;
  country?: string;
};

export const DECADES: [genre: string, decade: number][] = [
  ["Jazz", 1950], ["Jazz", 1960], ["Jazz", 1970],
  ["Rock", 1960], ["Rock", 1970], ["Rock", 1980], ["Rock", 1990], ["Rock", 2000],
  ["Electronic", 1980], ["Electronic", 1990], ["Electronic", 2000], ["Electronic", 2010],
  ["Hip Hop", 1990], ["Hip Hop", 2000], ["Hip Hop", 2010],
  ["Funk / Soul", 1960], ["Funk / Soul", 1970], ["Funk / Soul", 1980],
  ["Pop", 1980], ["Pop", 1990], ["Pop", 2000], ["Pop", 2010],
  ["Latin", 1970], ["Reggae", 1970], ["Folk, World, & Country", 1970],
  ["Blues", 1960], ["Classical", 1970], ["Stage & Screen", 1980],
];

/** como los escribe el catálogo; todos dan doce artistas distintos o más */
export const LABELS: { key: string; name: string; note: string; genres: string[] }[] = [
  { key: "Blue Note", name: "Blue Note", note: "Sello de jazz de Nueva York, desde 1939.", genres: ["Jazz"] },
  { key: "Impulse!", name: "Impulse!", note: "El sello de John Coltrane en los 60.", genres: ["Jazz"] },
  { key: "Verve Records", name: "Verve", note: "Sello de jazz, desde 1956.", genres: ["Jazz"] },
  { key: "ECM Records", name: "ECM", note: "Jazz y música contemporánea desde Múnich.", genres: ["Jazz", "Classical"] },
  { key: "4AD", name: "4AD", note: "El sello de Cocteau Twins y Pixies.", genres: ["Rock"] },
  { key: "Rough Trade", name: "Rough Trade", note: "El sello de The Smiths y The Strokes.", genres: ["Rock"] },
  { key: "Sub Pop", name: "Sub Pop", note: "El sello de Seattle que sacó el primer disco de Nirvana.", genres: ["Rock"] },
  { key: "Elefant Records", name: "Elefant", note: "Indie pop desde Madrid.", genres: ["Pop"] },
  { key: "Warp Records", name: "Warp", note: "Electrónica: Aphex Twin, Boards of Canada…", genres: ["Electronic"] },
  { key: "Ninja Tune", name: "Ninja Tune", note: "Electrónica desde Londres.", genres: ["Electronic", "Hip Hop"] },
  { key: "DFA", name: "DFA", note: "El sello de LCD Soundsystem.", genres: ["Electronic", "Rock"] },
  { key: "Mute", name: "Mute", note: "El sello de Depeche Mode.", genres: ["Electronic", "Rock"] },
  { key: "Stax", name: "Stax", note: "Soul de Memphis.", genres: ["Funk / Soul"] },
  { key: "Def Jam Recordings", name: "Def Jam", note: "Hip hop de Nueva York, desde 1984.", genres: ["Hip Hop"] },
  { key: "Stones Throw Records", name: "Stones Throw", note: "El sello de Madlib y J Dilla.", genres: ["Hip Hop", "Funk / Soul"] },
  { key: "Fania Records", name: "Fania", note: "El sello de la salsa de Nueva York.", genres: ["Latin"] },
  { key: "Trojan Records", name: "Trojan", note: "Reggae y ska desde Londres.", genres: ["Reggae"] },
];

export const COUNTRIES = ["Spain", "Japan", "Brazil", "Italy", "France", "Germany"];

const enc = encodeURIComponent;
const decadeWords = (d: number) => (d < 2000 ? `los ${d - 1900}` : d === 2000 ? "los 2000" : `los ${d}`);
/** «hip hop», «electrónica»: dentro de una frase no van en mayúscula */
export const genreInWords = (g: string) => (genreLabel(g) ?? g).toLowerCase();

export const soundSection = (s: Sound): CatalogueSection => ({
  id: `sonido:${s.key}`,
  query: `style=${enc(s.key)}`,
  title: s.label,
  note: s.note,
  kind: "sound",
  genres: s.genres,
});
export const SOUND_SECTIONS = SOUNDS.map(soundSection);

export const DECADE_SECTIONS: CatalogueSection[] = DECADES.map(([genre, decade]) => {
  const name = genreLabel(genre) ?? genre;
  return {
    id: `decada:${genre}:${decade}`,
    query: `genre=${enc(genre)}&decade=${decade}`,
    title: `${name} de ${decadeWords(decade)}`,
    note: "Los vinilos más buscados de esos años.",
    kind: "decade",
    genres: [genre],
    decade,
  };
});

export const LABEL_SECTIONS: CatalogueSection[] = LABELS.map((l) => ({
  id: `sello:${l.key}`,
  query: `label=${enc(l.key)}`,
  title: `Discos del sello ${l.name}`,
  note: l.note,
  kind: "label",
  genres: l.genres,
}));

export const COUNTRY_SECTIONS: CatalogueSection[] = COUNTRIES.map((c) => ({
  id: `pais:${c}`,
  query: `country=${enc(c)}`,
  title: `Vinilos editados en ${countryLabel(c)}`,
  note: "Las ediciones de allí que más gente busca.",
  kind: "country",
  genres: [],
  country: c,
}));

/** los que no son de ningún gusto; los años dependen del año en que se mire */
export function openSections(now: Date): CatalogueSection[] {
  return [
    ...ANNIVERSARIES.map((turns): CatalogueSection => {
      const year = anniversaryYear(now, turns);
      return {
        id: `cumple:${turns}`,
        query: `year=${year}`,
        title: `Vinilos de ${year}`,
        note: `Cumplen ${turns} años en ${year + turns}. Los más buscados de aquel año.`,
        kind: "anniversary",
        genres: [],
        decade: Math.floor(year / 10) * 10,
      };
    }),
    {
      id: "raros",
      query: "rare=1",
      title: "Casi imposibles de encontrar",
      note: "Los tienen 500 personas o menos en todo el mundo, y los buscan miles.",
      kind: "rare",
      genres: ["Jazz", "Electronic", "Funk / Soul"],
    },
    // esta la pinta `MostWanted`, con sus géneros para elegir
    { id: "buscados", query: "", title: "Los vinilos más buscados", note: "", kind: "wanted", genres: [] },
  ];
}
