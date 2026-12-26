export type Track = {
  position: string;
  title: string;
  duration: string;
};

export type Vinyl = {
  id: string;
  title: string;
  artist: string;
  year: number;
  genre: string;
  label: string;
  country: string;
  palette: string[];
  discogsId: number | null;
  cover: string | null;
  previewUrl: string | null;
  tracklist: Track[];
  /** el disco, cuando lo que suena es una de sus canciones (lib/track-sound) */
  album?: string;
};

/**
 * What a record shop puts on the shelf talker.
 *
 * Not stored: read from Discogs when somebody opens the card. See
 * `app/api/discogs/specs/route.ts` for why it is not a column.
 */
export type RecordSpecs = {
  label: string | null;
  /** the catalogue number — the one thing that identifies a pressing */
  catno: string | null;
  /** "LP, Album, Reissue, 180 g", already written as one line */
  formats: string[];
  country: string | null;
  released: string | null;
  genres: string[];
  styles: string[];
  pressedBy: string | null;
  barcode: string | null;
  /** what is etched in the run-out groove */
  matrix: string | null;
  credits: { role: string; names: string[] }[];
  /** the same credits by person — how a sleeve prints them */
  people: { name: string; roles: string[] }[];
  /** back, gatefold, inner sleeves, label scans; never the front */
  /** la portada de esta edición, grande */
  cover?: string | null;
  images: { thumb: string; full: string; wide: boolean }[];
  notes: string | null;
  tracklist?: Track[];
  have: number | null;
  want: number | null;
  rating: number | null;
  ratingCount: number | null;
  lowestPrice: number | null;
  forSale: number | null;
  url: string;
};
