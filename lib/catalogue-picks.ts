/**
 * Lo que Explorar saca del catálogo cuando la comunidad todavía es pequeña.
 *
 * Tres motivos para mirar un disco que no son «es famoso»: un sonido distinto
 * cada día, los que cumplen cincuenta años y los que casi nadie tiene.
 */

export type Sound = { key: string; label: string; note: string };

/** Los del catálogo (`key`, como él los escribe) que dan una fila con carácter. */
export const SOUNDS: Sound[] = [
  { key: "City Pop", label: "City pop", note: "Pop japonés de los 70 y los 80, para conducir de noche." },
  { key: "Krautrock", label: "Krautrock", note: "Rock alemán de los 70 que avanza como una máquina." },
  { key: "Bossanova", label: "Bossa nova", note: "Samba en voz baja, nacida en Río a finales de los 50." },
  { key: "Shoegaze", label: "Shoegaze", note: "Muros de guitarras y voces medio enterradas." },
  { key: "Italo-Disco", label: "Italo disco", note: "Sintetizadores y cajas de ritmos de la Italia de los 80." },
  { key: "Soul-Jazz", label: "Soul jazz", note: "Jazz con el ritmo del soul y mucho órgano." },
  { key: "Trip Hop", label: "Trip hop", note: "Bristol, los 90 y todo a medio tiempo." },
  { key: "Afrobeat", label: "Afrobeat", note: "Funk, jazz y ritmos de Nigeria, sin prisa por acabar." },
  { key: "Ambient", label: "Ambient", note: "Música que llena la habitación sin pedir atención." },
  { key: "Post-Punk", label: "Post-punk", note: "Lo que vino después del punk: más frío y más raro." },
  { key: "Jazz-Funk", label: "Jazz funk", note: "Jazz para bailar, con el bajo por delante." },
  { key: "Deep House", label: "Deep house", note: "House lento y cálido, para el final de la noche." },
  { key: "Psychedelic Rock", label: "Rock psicodélico", note: "Guitarras que se estiran y discos para oír enteros." },
];

/** el de hoy: uno por día, por orden, para todo el mundo el mismo */
export const todaySound = (day: number): Sound => SOUNDS[day % SOUNDS.length];

export const isSound = (key: string) => SOUNDS.some((s) => s.key === key);

export const anniversaryYear = (now: Date) => now.getFullYear() - 50;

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
