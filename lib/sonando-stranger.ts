import type { Song } from "@/lib/recognise";
import { bareTitle, songsOf } from "@/lib/sonando";
import { sameTitle } from "@/lib/find-owned";
import { songKey } from "@/lib/track-sound";
import type { Track, Vinyl } from "@/lib/types";

/**
 * Un disco que no está en la colección, con la forma de los que sí: así la
 * pantalla lo trata igual. Solo tiene lo que dijo quien lo reconoció.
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
