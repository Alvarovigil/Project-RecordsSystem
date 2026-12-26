import { NextRequest } from "next/server";
import { DAY_MS, readCatalogueCache, writeCatalogueCache } from "@/lib/catalogue-cache";
import { clientKey, clientRequestWait, rateLimitedResponse } from "@/lib/discogs-budget";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

/**
 * Thirty seconds of every track, so a tracklist can be listened to.
 *
 * A record here has exactly one preview — the first song of the album, found
 * once at import — which is enough to answer "what does this sound like" and
 * nothing at all for a tracklist. Reading a list of titles you cannot press is
 * the most database-like thing left on the record screen.
 *
 * Apple has a preview for every track and hands them over in one lookup by
 * album, with no key and no authentication. The match is by title, normalised:
 * a vinyl pressing and a digital release agree on the songs and disagree on
 * everything around them — punctuation, "(Remastered 2011)", the side the
 * track sits on — so anything that is not a letter or a digit is thrown away
 * before comparing.
 *
 * Cached for a month against what was actually asked of Apple — the artist and
 * the album — and never against the release id that came along with them. The
 * id proves nothing: whoever calls can send one record's id with another
 * record's name, and the answer would have been kept for everybody.
 */
const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    // "Song (Remastered)" and "Song - Live Version" are the same song here
    .replace(/\s*[([].*?[)\]]\s*/g, " ")
    .replace(/[^a-z0-9]/g, "");

/** los fragmentos, y si salen del disco entero o de canciones sueltas suyas */
type Heard = { tracks: Record<string, string>; whole: boolean; /** el disco entero, en orden */ songs?: Listed[] };
type Listed = { title: string; seconds: number };
type Found = {
  wrapperType?: string;
  collectionId?: number;
  collectionName?: string;
  artistName?: string;
  trackName?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
};

const ask = async (path: string): Promise<Found[]> => {
  const r = await fetch(`https://itunes.apple.com/${path}`, { signal: AbortSignal.timeout(5000) });
  // «ahora no» no es «no hay»: quien pregunta tiene que poder volver a probar
  if (!r.ok) throw new Error(`preview ${r.status}`);
  return (await r.json()).results ?? [];
};

/** título → fragmento; los videoclips se quedan fuera, que aquí no suenan */
function byTitle(songs: Found[]): Record<string, string> {
  const tracks: Record<string, string> = {};
  for (const s of songs) {
    const title = norm(s.trackName ?? "");
    if (title && s.previewUrl && !/^https:\/\/video-ssl\./i.test(s.previewUrl) && !tracks[title])
      tracks[title] = s.previewUrl;
  }
  return tracks;
}

/**
 * El disco, por tres caminos y en orden de confianza.
 *
 * Buscar álbumes se deja discos enteros: «Currents» no sale, y sí el de sus
 * remezclas, que es lo que sonaba. Buscando canciones aparece. Y si el disco no
 * está de ninguna manera, valen las canciones del mismo artista: se emparejan
 * por título con la lista, así que la que suena es la que se ha pulsado.
 */
async function hear(artist: string, album: string): Promise<Heard> {
  // sin tildes: con ellas hay búsquedas que vuelven vacías
  const term = encodeURIComponent(
    `${artist} ${album}`.normalize("NFD").replace(/[\u0300-\u036f]/g, ""),
  );
  const target = norm(album);
  const who = norm(artist);
  const theirs = (c: Found) => norm(c.artistName ?? "").includes(who);
  const exact = (c: Found) => theirs(c) && norm(c.collectionName ?? "") === target;
  const near = (c: Found) =>
    theirs(c) &&
    Boolean(target) &&
    norm(c.collectionName ?? "").startsWith(target) &&
    !/remix|b-sides|live|karaoke|instrumental|tribute|- single/i.test(c.collectionName ?? "");

  const albums = await ask(`search?term=${term}&entity=album&limit=10`);
  let pick = albums.find(exact);
  let songs: Found[] = [];
  if (!pick) {
    songs = await ask(`search?term=${term}&entity=song&limit=100`);
    pick = songs.find(exact) ?? albums.find(near) ?? songs.find(near);
  }
  if (pick?.collectionId) {
    const all = await ask(`lookup?id=${pick.collectionId}&entity=song&limit=200`);
    const listed = all.filter((r) => r.wrapperType === "track");
    const tracks = byTitle(listed);
    // sin los videoclips, que van al final
    const songs = listed.flatMap(({ trackName: title, previewUrl, trackTimeMillis = 0 }) =>
      title && previewUrl && tracks[norm(title)] === previewUrl ? [{ title, seconds: Math.round(trackTimeMillis / 1000) }] : [],
    );
    if (Object.keys(tracks).length > 0) return { tracks, whole: true, songs };
  }
  return { tracks: byTitle(songs.filter(theirs)), whole: false };
}

export async function GET(req: NextRequest) {
  const artist = req.nextUrl.searchParams.get("artist")?.trim().slice(0, 200);
  const album = req.nextUrl.searchParams.get("album")?.trim().slice(0, 200);
  /* `listen=1`: no la lista, sino algo que suene. Contesta con el primer
     fragmento, y con un 404 si no hay ninguno (ver lib/catalogue-sound). */
  const listen = req.nextUrl.searchParams.get("listen") === "1";
  /* `songs=1`: además, los títulos en orden y lo que dura cada uno, para un disco
     del que solo se sabe el nombre (lib/sonando-stranger) */
  const named = req.nextUrl.searchParams.get("songs") === "1";
  const answer = ({ tracks, whole, songs = [] }: Heard, extra = {}) => {
    if (!listen) return Response.json({ tracks, whole, ...(named && { songs }), ...extra });
    // el corte que da nombre al disco, si está; si no, el que haya
    // canciones sueltas del artista no son este disco: antes nada que otra cosa
    const first = whole ? tracks[norm(album ?? "")] ?? Object.values(tracks)[0] : undefined;
    return first
      ? new Response(null, {
          status: 307,
          headers: {
            Location: `/api/preview?url=${encodeURIComponent(first)}`,
            "Cache-Control": "private, max-age=3600",
          },
        })
      : new Response(null, { status: 404 });
  };
  if (!artist || !album) return answer({ tracks: {}, whole: false });

  // v3: la v2 guardó, para algunos discos, los fragmentos de otro parecido
  const key = `tracks:v3:${JSON.stringify([artist, album]).toLowerCase()}`;
  const sb = getSupabaseAdminClient();
  const known = await readCatalogueCache<Heard>(sb, key, 30 * DAY_MS);
  // lo guardado antes de tener los títulos se vuelve a preguntar cuando hacen falta
  if (known && !(named && known.whole && !known.songs)) return answer(known, { cached: true });

  // no gasta catálogo, pero cada pregunta nueva deja una fila
  const wait = clientRequestWait("preview", clientKey(req.headers));
  if (wait > 0) return rateLimitedResponse(wait, { tracks: {} });

  let heard: Heard = { tracks: {}, whole: false };
  try {
    heard = await hear(artist, album);
  } catch {
    return answer(heard, { failed: true });
  }
  if (Object.keys(heard.tracks).length > 0) await writeCatalogueCache(sb, key, heard);
  return answer(heard);
}
