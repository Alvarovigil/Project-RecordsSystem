import type { Song } from "@/lib/recognise";
import { bareTitle, songsOf } from "@/lib/sonando";
import { sameTitle } from "@/lib/find-owned";
import { songKey } from "@/lib/track-sound";
import type { Track, Vinyl } from "@/lib/types";

/**
 * Un disco que no está en la colección, con la forma de los que sí: así la
 * pantalla y el oído lo tratan igual. Solo tiene lo que dijo quien lo reconoció.
 */
const MARK = "fuera:";
export const isStranger = (v: Pick<Vinyl, "id">) => v.id.startsWith(MARK);

const clock = (seconds: number | null) =>
  seconds ? `${Math.floor(seconds / 60)}:${String(Math.round(seconds) % 60).padStart(2, "0")}` : "";
const track = (title: string, length: number | null): Track => ({ position: "", title: bareTitle(title), duration: clock(length && Math.floor(length)) });

type Heard = Pick<Song, "title" | "artist" | "album" | "cover"> & { length?: number | null };

export function strangerOf({ title, artist, album, cover, length = null }: Heard): Vinyl {
  const record = album || bareTitle(title);
  return {
    id: `${MARK}${songKey(artist) || artist}:${songKey(record) || record}`,
    title: record,
    artist,
    year: 0,
    genre: "",
    label: "",
    country: "",
    palette: [],
    discogsId: null,
    cover: cover || null,
    previewUrl: null,
    tracklist: [track(title, length)],
  };
}

/** el puesto de una canción; -1 si no está */
export const placeIn = (vinyl: Vinyl, title: string) => songsOf(vinyl).findIndex((s) => sameTitle(s.title, title));

/** otra canción del mismo disco: se le añade a lo que ya se sabía de él */
export function withSong(vinyl: Vinyl, { title, length = null }: Heard): Vinyl {
  return placeIn(vinyl, title) >= 0 ? vinyl : { ...vinyl, tracklist: [...vinyl.tracklist, track(title, length)] };
}

/** el disco entero, con todas sus canciones en orden; el mismo si no se encuentra */
export async function wholeOf(vinyl: Vinyl, signal?: AbortSignal): Promise<Vinyl> {
  try {
    const q = new URLSearchParams({ artist: vinyl.artist, album: vinyl.title, songs: "1" });
    const r = await fetch(`/api/preview/album?${q}`, { signal });
    const songs: { title: string; seconds: number }[] = r.ok ? ((await r.json()).songs ?? []) : [];
    const whole = { ...vinyl, tracklist: songs.map((s) => track(s.title, s.seconds)) };
    // si no están las que ya se han oído, es otro disco
    return songs.length > 0 && songsOf(vinyl).every((s) => placeIn(whole, s.title) >= 0) ? whole : vinyl;
  } catch {
    return vinyl;
  }
}
