/** Lo que el servidor sabe de un disco del catálogo común. */
export type PublicRecord = {
  slug: string;
  discogsId: number | null;
  title: string;
  artist: string;
  year: number | null;
  genre: string | null;
  label: string | null;
  country: string | null;
  cover: string | null;
};

/** lo que sabe de un disco quien solo lo enseña: lo justo para pintar su página */
export const briefRecord = (r: Pick<PublicRecord, "slug" | "title" | "artist" | "cover">): PublicRecord => ({
  slug: r.slug,
  title: r.title,
  artist: r.artist,
  cover: r.cover,
  discogsId: null,
  year: null,
  genre: null,
  label: null,
  country: null,
});
