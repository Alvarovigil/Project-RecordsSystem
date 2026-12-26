import type { Song } from "@/lib/recognise";

/** lo que las tiendas digitales añaden al nombre y en la funda no está */
const EXTRA =
  /\b(remaster(ed|izado|izada)?|deluxe|expanded|anniversary|aniversario|edition|edición|version|versión|bonus|explicit|mono|stereo|single|ep|soundtrack|banda sonora|\d{4} mix)\b/i;
/** «Red (Taylor's Version)» es otro disco, no otra tirada de «Red» */
const OWN = /['’]s version/i;
const extra = (words: string) => EXTRA.test(words) && !OWN.test(words);
/** un paréntesis o un corchete, con otro dentro si lo hay */
const ASIDE = /\s*[([](?:[^()[\]]|[([][^()[\]]*[)\]])*[)\]]/g;

/** el nombre como está en la funda: «Rumours (2004 Remaster)» → «Rumours» */
export function cleanName(name: string): string {
  const next = name
    .replace(ASIDE, (aside) => (extra(aside) ? "" : aside))
    .replace(/\s+[-–—]\s+([^-–—]*)$/, (all, tail: string) => (extra(tail) ? "" : all))
    .replace(/\s+/g, " ")
    .trim();
  // «Rumours - Super Deluxe - 2013 Remaster» lleva dos
  return next === name ? next : cleanName(next);
}

/** de «Dua Lipa feat. DaBaby», quien firma el disco */
export const mainArtist = (artist: string) =>
  artist
    .replace(/\s*[([]?\b(feat|ft|featuring|con la colaboración de)\b\.?.*$/i, "")
    .trim() || artist;

/**
 * Lo que se busca en el catálogo cuando se reconoce una canción: el artista y
 * el álbum, en ese orden, que es como el catálogo titula sus fichas. Sin álbum,
 * la canción: puede que haya salido en un single.
 */
export function songQuery(song: Pick<Song, "title" | "artist" | "album">): string {
  const artist = mainArtist(song.artist);
  const record = cleanName(song.album ?? "") || cleanName(song.title);
  return `${artist} ${record}`.trim();
}
