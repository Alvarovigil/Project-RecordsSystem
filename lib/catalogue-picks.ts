/**
 * Lo que Explorar saca del catálogo cuando la comunidad todavía es pequeña.
 *
 * Motivos para mirar un disco que no son «es famoso»: un sonido, los que
 * cumplen años redondos, los que casi nadie tiene… Qué secciones salen cada
 * día lo decide lib/explore-day con el repertorio de lib/catalogue-sections.
 */

export type Sound = {
  key: string;
  label: string;
  note: string;
  /** los géneros del catálogo a los que toca, para saber a quién le pilla cerca */
  genres: string[];
};

/** Los del catálogo (`key`, como él los escribe) que dan una fila con carácter. */
export const SOUNDS: Sound[] = [
  { key: "City Pop", label: "City pop", note: "Pop japonés de los 70 y los 80, para conducir de noche.", genres: ["Pop", "Funk / Soul"] },
  { key: "Krautrock", label: "Krautrock", note: "Rock alemán de los 70 que avanza como una máquina.", genres: ["Rock", "Electronic"] },
  { key: "Bossanova", label: "Bossa nova", note: "Samba en voz baja, nacida en Río a finales de los 50.", genres: ["Latin", "Jazz"] },
  { key: "Shoegaze", label: "Shoegaze", note: "Muros de guitarras y voces medio enterradas.", genres: ["Rock"] },
  { key: "Italo-Disco", label: "Italo disco", note: "Sintetizadores y cajas de ritmos de la Italia de los 80.", genres: ["Electronic"] },
  { key: "Soul-Jazz", label: "Soul jazz", note: "Jazz con el ritmo del soul y mucho órgano.", genres: ["Jazz", "Funk / Soul"] },
  { key: "Trip Hop", label: "Trip hop", note: "Bristol, los 90 y todo a medio tiempo.", genres: ["Electronic", "Hip Hop"] },
  { key: "Afrobeat", label: "Afrobeat", note: "Funk, jazz y ritmos de Nigeria, sin prisa por acabar.", genres: ["Funk / Soul", "Jazz"] },
  { key: "Ambient", label: "Ambient", note: "Música que llena la habitación sin pedir atención.", genres: ["Electronic"] },
  { key: "Post-Punk", label: "Post-punk", note: "Lo que vino después del punk: más frío y más raro.", genres: ["Rock"] },
  { key: "Jazz-Funk", label: "Jazz funk", note: "Jazz para bailar, con el bajo por delante.", genres: ["Jazz", "Funk / Soul"] },
  { key: "Deep House", label: "Deep house", note: "House lento y cálido, para el final de la noche.", genres: ["Electronic"] },
  { key: "Psychedelic Rock", label: "Rock psicodélico", note: "Guitarras que se estiran y discos para oír enteros.", genres: ["Rock"] },
  { key: "Techno", label: "Techno", note: "Música electrónica nacida en Detroit en los 80.", genres: ["Electronic"] },
  { key: "House", label: "House", note: "Música de baile nacida en los clubes de Chicago en los 80.", genres: ["Electronic"] },
  { key: "IDM", label: "IDM", note: "Electrónica de los 90 más para escuchar que para bailar.", genres: ["Electronic"] },
  { key: "Synth-pop", label: "Synth pop", note: "Pop hecho con sintetizadores.", genres: ["Electronic", "Pop"] },
  { key: "Disco", label: "Disco", note: "La música de baile de los 70.", genres: ["Electronic", "Funk / Soul"] },
  { key: "Hard Bop", label: "Hard bop", note: "Jazz de los 50 y los 60, con blues y góspel.", genres: ["Jazz"] },
  { key: "Modal", label: "Jazz modal", note: "Jazz con pocos acordes y mucho sitio para improvisar.", genres: ["Jazz"] },
  { key: "Fusion", label: "Jazz fusión", note: "Jazz con guitarras eléctricas y sintetizadores.", genres: ["Jazz"] },
  { key: "Flamenco", label: "Flamenco", note: "Del cante clásico al flamenco de ahora.", genres: ["Latin", "Folk, World, & Country", "Pop"] },
  { key: "Salsa", label: "Salsa", note: "Ritmos cubanos y puertorriqueños, desde Nueva York.", genres: ["Latin"] },
  { key: "MPB", label: "Música popular brasileña", note: "Canción brasileña de los 60 en adelante.", genres: ["Latin"] },
  { key: "Boom Bap", label: "Boom bap", note: "El hip hop de Nueva York de los 90.", genres: ["Hip Hop"] },
  { key: "Neo Soul", label: "Neo soul", note: "Soul de los 90 en adelante, con jazz y hip hop.", genres: ["Funk / Soul", "Hip Hop"] },
  { key: "Dub", label: "Dub", note: "Reggae mezclado con ecos y mucho bajo.", genres: ["Reggae", "Electronic"] },
  { key: "Indie Rock", label: "Indie rock", note: "Bandas de guitarras, de los 80 hasta hoy.", genres: ["Rock"] },
  { key: "Indie Pop", label: "Indie pop", note: "Canciones pop de grupos independientes.", genres: ["Pop", "Rock"] },
  { key: "Dream Pop", label: "Dream pop", note: "Pop con guitarras suaves y mucha reverberación.", genres: ["Rock", "Pop"] },
  { key: "Garage Rock", label: "Garage rock", note: "Rock directo y sin pulir, de los 60 en adelante.", genres: ["Rock"] },
  { key: "Folk Rock", label: "Folk rock", note: "Canción de autor con banda.", genres: ["Rock", "Folk, World, & Country"] },
];

export const isSound = (key: string) => SOUNDS.some((s) => s.key === key);

/** los cumpleaños redondos que se enseñan */
export const ANNIVERSARIES = [50, 40, 30] as const;
export const anniversaryYear = (now: Date, turns: number = 50) => now.getFullYear() - turns;

/** Casi imposible de encontrar: lo tienen quinientos como mucho, y por cada uno
 *  lo buscan cuatro. */
export const isRare = (want: number, have: number) => have > 0 && have <= 500 && want >= have * 4;

/**
 * El nombre de un disco tal como se diría.
 *
 * El catálogo escribe el original y su lectura («Timely!! = タイムリー»), un
 * asterisco cuando el nombre varía y un número para distinguir a dos que se
 * llaman igual. Son apuntes de archivo, no parte del título.
 */
export function tidyTitle(title: string): string {
  return title
    .split(" - ")
    .map((half) => half.split(" = ")[0])
    .join(" - ")
    .replace(/\*/g, "")
    .replace(/\s\(\d+\)/g, "")
    .trim();
}

/** Un disco por artista: seis seguidos del mismo no enseñan un sonido. */
export function onePerArtist<T extends { title: string }>(rows: T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((r) => {
    const artist = r.title.split(" - ")[0].toLowerCase();
    if (seen.has(artist)) return false;
    seen.add(artist);
    return true;
  });
}
