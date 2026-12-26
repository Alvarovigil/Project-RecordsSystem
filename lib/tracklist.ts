import type { Track } from "./types";

/** las canciones de una edición, como las guarda la app */
export const tracksOf = (release: { tracklist?: Partial<Track>[] }): Track[] =>
  (release.tracklist ?? []).map((t) => ({
    position: t.position || "",
    title: t.title || "",
    duration: t.duration || "",
  }));

export type PlacedTrack = {
  disc: number;
  side: string;
  track: Track;
  /** su sitio en la lista original */
  index: number;
  /** un título entre canciones («Mov II»), no una canción */
  heading: boolean;
};

/**
 * Where a track sits, from the only clue there is.
 *
 * The catalogue writes positions three ways and this app has to read all of
 * them. "1A1" says disc and side outright. "A1" and "C1" say only the side —
 * and on a double LP the sides run A B C D across two discs, so the letter is
 * the disc: A and B are the first record, C and D the second. A single letter
 * is a 7": one song per side. A bare number belongs to whatever came before.
 *
 * Una fila sin posición, en un disco que sí las tiene, es un título: se queda
 * con la canción que viene detrás. Contada como canción, «Mov II» salía de
 * tema 7 al final de la cara A y era el nombre de lo que empieza en la B.
 */
export function placeTracks(tracks: Track[]): PlacedTrack[] {
  let disc = 1;
  let side = "";
  const positioned = tracks.some((t) => (t.position ?? "").trim());
  const placed = tracks.map((track, index) => {
    const p = (track.position ?? "").trim();
    const numbered = p.match(/^(\d+)\s*[-–.]?\s*([A-Za-z])/);
    const lettered = p.match(/^([A-Za-z])(?:\s*\d|$)/);
    if (numbered) {
      disc = Number(numbered[1]);
      side = numbered[2].toUpperCase();
    } else if (lettered) {
      side = lettered[1].toUpperCase();
      const nth = side.charCodeAt(0) - 64; // A = 1
      disc = Math.max(1, Math.ceil(nth / 2));
    }
    return { disc, side, track, index, heading: positioned && !p && !track.duration };
  });
  // de atrás adelante: dos títulos seguidos van los dos con la misma canción
  for (let i = placed.length - 2; i >= 0; i--) {
    if (placed[i].heading) {
      placed[i].disc = placed[i + 1].disc;
      placed[i].side = placed[i + 1].side;
    }
  }
  // un título al final no anuncia nada
  while (placed.length && placed[placed.length - 1].heading) placed.pop();
  return placed;
}
