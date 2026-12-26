import { placeTracks } from "@/lib/tracklist";
import { seconds } from "@/lib/track-sound";
import type { Vinyl } from "@/lib/types";

/** una canción, con lo que hace falta saber mientras suena */
export type Song = {
  title: string;
  /** «Cara A», «Disco 2 · Cara C»; vacío si el catálogo no lo dice */
  side: string;
  /** su puesto en la cara, y cuántas tiene */
  nth: number;
  of: number;
  /** segundos; 0 si no se sabe */
  length: number;
};

export function songsOf(vinyl: Pick<Vinyl, "tracklist">): Song[] {
  const placed = placeTracks(vinyl.tracklist ?? []).filter((p) => !p.heading);
  const many = new Set(placed.map((p) => p.disc)).size > 1;
  const face = (p: (typeof placed)[number]) => `${p.disc}${p.side}`;
  return placed.map((p) => {
    const mates = placed.filter((q) => face(q) === face(p));
    return {
      title: p.track.title,
      side: [many && `Disco ${p.disc}`, p.side && `Cara ${p.side}`].filter(Boolean).join(" · "),
      nth: mates.indexOf(p) + 1,
      of: mates.length,
      length: seconds(p.track.duration ?? ""),
    };
  });
}

/** qué pasa al acabar una canción: sigue la cara, hay que levantarse, o se acabó */
export function after(songs: Song[], at: number): "next" | "flip" | "end" {
  if (at >= songs.length - 1) return "end";
  return songs[at].side === songs[at + 1].side ? "next" : "flip";
}

/** «Dreams - 2004 Remaster» es «Dreams»: en un cartel no se pone la edición */
export const bareTitle = (title: string) =>
  title
    .replace(/\s+[-–—]\s+[^-–—]*\b(remaster(ed)?|version|versión|mono|stereo|edit|mix|live|en directo)\b.*$/i, "")
    .replace(/\s*[([][^)\]]*\b(remaster(ed)?|deluxe|anniversary|expanded)\b[^)\]]*[)\]]/gi, "")
    .trim() || title;
