import { placeTracks } from "@/lib/tracklist";
import type { DiscFacts, Track } from "@/lib/types";

/** lo que lleva impreso una galleta; lo que no se sabe, no sale */
export type Print = {
  title: string;
  artist: string;
  label?: string | null;
  catno?: string | null;
  year?: string | number | null;
  /** la letra de la cara */
  side?: string;
  songs?: string[];
};

export type Face = {
  side: string;
  songs: string[];
  /** el puesto de su primera canción en `songsOf` */
  from: number;
};

/** las caras de una edición, en orden, con sus canciones */
export function facesOf(tracks: Track[]): Face[] {
  const faces: (Face & { key: string })[] = [];
  placeTracks(tracks)
    .filter((p) => !p.heading)
    .forEach(({ disc, side, track }, from) => {
      const key = `${disc}${side}`;
      const last = faces[faces.length - 1];
      if (last?.key === key) last.songs.push(track.title);
      else faces.push({ key, side, songs: [track.title], from });
    });
  return faces;
}

/** en qué cara cae una canción */
export const faceAt = (faces: Face[], song: number) =>
  Math.max(0, faces.findLastIndex((f) => f.from <= song));

export function printOf(
  { title, artist }: { title: string; artist?: string | null },
  facts: Pick<DiscFacts, "label" | "catno" | "year" | "tracks">,
  face = 0,
): Print {
  const { side, songs } = facesOf(facts.tracks ?? [])[face] ?? {};
  return { title, artist: artist ?? "", label: facts.label, catno: facts.catno, year: facts.year, side, songs };
}
