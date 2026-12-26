import type { Song } from "@/lib/recognise";
import { songsOf } from "@/lib/sonando";
import { songKey } from "@/lib/track-sound";
import type { Vinyl } from "@/lib/types";

/**
 * La canción que suena, en uno de tus discos.
 *
 * Quien reconoce y el catálogo escriben lo mismo de dos maneras: «Help! -
 * Remastered 2009» y «Help!», «Beatles, The» y «The Beatles». Aquí se quitan
 * esas diferencias y se elige el disco que más se parece: primero el mismo
 * álbum, y entre dos canciones casi iguales, la que dura lo mismo.
 */

/** lo que va tras un guion y no es parte del título */
const VERSION =
  /\s+[-–—]\s+(?:(?!\s[-–—]\s).)*(?<!\p{L})(remaster\p{L}*|version|versión|mono|stereo|estéreo|live|directo|vivo|edit|mix|remix|single|sencillo|ep|bonus|deluxe|demo|anniversary|aniversario|soundtrack)(?!\p{L}).*$/iu;
const GUESTS = /\s+(feat|ft|featuring)\.?\s.+$/i;
const OTHER_ALPHABET = /[^\p{Script=Latin}\P{L}]/u;

/** `songKey` tira lo que no es latino: en esos títulos se dejan sus letras */
const keyOf = (s: string) =>
  OTHER_ALPHABET.test(s) ? s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "") : songKey(s);

const plain = (s: string) =>
  s
    .replace(VERSION, "")
    .replace(GUESTS, "")
    .replace(/&/g, " and ")
    .replace(/(?<!\p{L})(pt|part|parte)s?(?!\p{L})\.?/giu, "part");

/** «Help! (Live) - Remastered 2009» → «help» */
const titleKey = (s: string) => keyOf(plain(s));
/** lo mismo sin perder lo del paréntesis, que a veces sí es el título */
const fullKey = (s: string) => keyOf(plain(s).replace(/[()[\]]/g, " "));

export function sameTitle(a: string, b: string): "exact" | "close" | null {
  if (fullKey(a) && fullKey(a) === fullKey(b)) return "exact";
  return titleKey(a) && titleKey(a) === titleKey(b) ? "close" : null;
}

const nameKey = (s: string) => keyOf(s.replace(/\s*\(\d+\)/g, "").replace(/(?<!\p{L})the(?!\p{L})/giu, " "));
const namesIn = (s: string) =>
  [s, ...s.split(/,|&|\/|;|\+|(?<!\p{L})(?:and|y|x|with|con|feat|ft|featuring)(?!\p{L})/iu)].map(nameKey).filter(Boolean);
export const sameArtist = (a: string, b: string) => {
  const those = new Set(namesIn(b));
  return namesIn(a).some((n) => those.has(n));
};
const isVarious = (artist: string) => /^(various|varios)(artists|artistas)?$/.test(nameKey(artist));

export type Owned = {
  vinyl: Vinyl;
  /** su puesto en `songsOf(vinyl)`, que es como cuenta «Sonando» */
  index: number;
};

/** el disco que tiene esa canción, o null si no está en ninguno */
export function findOwned(
  song: Pick<Song, "title" | "artist"> & Partial<Pick<Song, "album" | "length">>,
  vinilos: Vinyl[],
): Owned | null {
  let best: Owned | null = null;
  let top = 0;
  for (const vinyl of vinilos) {
    const artist = sameArtist(song.artist, vinyl.artist);
    const various = !artist && isVarious(vinyl.artist);
    if (!artist && !various) continue;
    const album = song.album ? sameTitle(song.album, vinyl.title) !== null : false;
    songsOf(vinyl).forEach((track, index) => {
      // dos canciones en un mismo corte: «Una / Otra»
      const found = [track.title, ...track.title.split(/\s+\/\s+/)].map((t) => sameTitle(song.title, t));
      const title = found.includes("exact") ? "exact" : found.find(Boolean);
      if (!title) return;
      const apart = song.length && track.length ? Math.abs(song.length - track.length) : null;
      // en un recopilatorio no se sabe de quién es cada una: hace falta otra prueba
      if (various && !album && (apart === null || apart > 3)) return;
      const score =
        (artist ? 10 : 5) + (album ? 8 : 0) + (title === "exact" ? 2 : 0) + (apart !== null && apart <= 8 ? 1 : 0);
      if (score > top) {
        top = score;
        best = { vinyl, index };
      }
    });
  }
  return best;
}
