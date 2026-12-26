import { throughOurCover } from "@/lib/cover";
import { findOwned, sameArtist, sameTitle } from "@/lib/find-owned";
import { cleanName, mainArtist } from "@/lib/song-query";
import type { Vinyl } from "@/lib/types";

/**
 * En qué disco salió una canción.
 *
 * Quien reconoce el sonido acierta con el título y el artista, pero del álbum
 * dice cualquiera donde salga, casi siempre un recopilatorio. Apple sabe cuándo
 * salió cada disco: el original es el del propio artista que salió a la vez que
 * la canción. Si no se ve claro, ninguno: un disco falso manda a la persona a
 * buscar lo que no es. Solo servidor.
 */
type Row = {
  wrapperType?: string;
  trackName?: string;
  artistName?: string;
  collectionId?: number;
  collectionName?: string;
  releaseDate?: string;
  trackCount?: number;
  artworkUrl100?: string;
};
export type Album = { album: string; cover: string | null };

const COMPILATION =
  /(?<!\p{L})(greatest|best of|hits|anthology|antología|collection|colección|essentials?|compilation|recopilatorio|lo mejor|éxitos|singles|classics|clásicos|now that'?s what|top \d+|ultimate|definitive|box ?set|playlist|karaoke|tribute|tributo|remix(es)?|b-sides|instrumental|original (motion picture )?soundtrack)(?!\p{L})|^gold$/iu;
const LIVE = /\(live|\[live|(?<!\p{L})live (at|in|from|on|around)(?!\p{L})|[-–—:] live(?!\p{L})|^live(?!\p{L})(?= *([(\d]|$))|(en directo|en vivo|unplugged|(peel|bbc|maida vale) sessions?)(?!\p{L})/iu;
/** un disco en directo de verdad, y no un recopilatorio con directos */
export const isLiveRecord = (name: string) => LIVE.test(name) && !COMPILATION.test(name);
const LOOSE = /\s-\s(single|ep)$/i;

/** «Feel Good Inc. (feat. De La Soul)» y «Walk of Life (Remastered 1996)», sin lo que sobra */
const bare = (title: string) => cleanName(title.replace(/\s*[([](feat|ft|featuring|with|con)\b[^)\]]*[)\]]/gi, ""));

const OTHER_TAKE =
  /(?<!\p{L})(live|directo|vivo|demo|maqueta|mix|remix|edit|version|versión|karaoke|instrumental|acoustic|acústico|acústica|session|rehearsal|outtake|take|cover|unplugged)(?!\p{L})/iu;

/** las filas que son esa canción, y no un directo, una maqueta o la de otro */
export const takesOf = (title: string, artist: string, rows: Row[]) =>
  rows.filter(
    ({ collectionId, trackName = "", artistName = "" }) =>
      collectionId &&
      sameTitle(bare(trackName), bare(title)) !== null &&
      (OTHER_TAKE.test(title) || !OTHER_TAKE.test(trackName)) &&
      sameArtist(artistName, mainArtist(artist)),
  );

/** cuánto puede tardar en salir el disco después de la canción: un single adelantado */
const SOON = 2 * 365 * 864e5;
const when = (r: Row) => Date.parse(r.releaseDate ?? "") || Infinity;

/** de los discos donde sale, el suyo; null si no está claro */
export function pickOriginal(title: string, artist: string, takes: Row[], albums: Row[]): Album | null {
  // la del medio: siempre hay algún recopilatorio con una fecha disparatada
  const dates = takes.map(when).sort((a, b) => a - b);
  const born = dates[(dates.length - 1) >> 1] ?? Infinity;
  const its = albums
    .filter((a) => {
      const name = a.collectionName ?? "";
      return (
        name &&
        sameArtist(a.artistName ?? "", mainArtist(artist)) &&
        !COMPILATION.test(name) &&
        !LIVE.test(name) &&
        !LOOSE.test(name) &&
        (a.trackCount ?? 999) > 4 &&
        when(a) - born <= SOON
      );
    })
    // el más antiguo; de las ediciones de un mismo año, la que no trae añadidos
    .sort((a, b) => year(a) - year(b) || (a.trackCount ?? 999) - (b.trackCount ?? 999));
  if (its.length === 0) return null;
  // un single se llama como la canción y sale el mismo año que su álbum: mejor el álbum
  const single = (a: Row) => sameTitle(a.collectionName!, title) !== null;
  const first = its.find((a) => year(a) === year(its[0]) && !single(a)) ?? its[0];
  const art = first.artworkUrl100?.replace("100x100", "600x600");
  return { album: cleanName(first.collectionName!), cover: throughOurCover(art) ?? null };
}
const year = (r: Row) => new Date(when(r)).getUTCFullYear();

/** pregunta a Apple; null si no lo sabe, no contesta o no da tiempo */
export async function originalAlbum(title: string, artist: string, patience = 4000): Promise<Album | null> {
  const signal = AbortSignal.timeout(patience);
  const ask = async (path: string, params: Record<string, string>): Promise<Row[]> => {
    const r = await fetch(`https://itunes.apple.com/${path}?${new URLSearchParams(params)}`, { signal });
    if (!r.ok) throw new Error(`Apple ${r.status}`);
    return (await r.json()).results ?? [];
  };
  try {
    // sin tildes: con ellas hay búsquedas que vuelven vacías
    const term = `${mainArtist(artist)} ${bare(title)}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const takes = takesOf(title, artist, await ask("search", { term, entity: "song", limit: "100", country: "ES" }));
    const ids = [...new Set(takes.map((t) => t.collectionId))].slice(0, 50);
    if (ids.length === 0) return null;
    const albums = await ask("lookup", { id: ids.join(","), country: "ES" });
    return pickOriginal(title, artist, takes, albums);
  } catch (e) {
    console.error("[reconocer] sin disco:", (e as Error).message);
    return null;
  }
}

export type Mine = Pick<Vinyl, "artist" | "title" | "tracklist">;
/**
 * El disco que se dice: uno tuyo donde esté la canción (y si son varios, el
 * original); si no, el original.
 */
export function albumFor(song: { title: string; artist: string }, original: Album | null, mine: Mine[]): Album {
  const own = findOwned({ ...song, album: original?.album }, mine as Vinyl[])?.vinyl.title;
  if (own && !(original && sameTitle(own, original.album))) return { album: own, cover: null };
  return original ?? { album: "", cover: null };
}
