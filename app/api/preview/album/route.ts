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

export async function GET(req: NextRequest) {
  const artist = req.nextUrl.searchParams.get("artist")?.trim().slice(0, 200);
  const album = req.nextUrl.searchParams.get("album")?.trim().slice(0, 200);
  if (!artist || !album) return Response.json({ tracks: {} });

  const key = `tracks:v2:${JSON.stringify([artist, album]).toLowerCase()}`;
  const sb = getSupabaseAdminClient();
  const known = await readCatalogueCache<Record<string, string>>(sb, key, 30 * DAY_MS);
  if (known) return Response.json({ tracks: known, cached: true });

  // no gasta catálogo, pero cada pregunta nueva deja una fila
  const wait = clientRequestWait("preview", clientKey(req.headers));
  if (wait > 0) return rateLimitedResponse(wait, { tracks: {} });

  const tracks: Record<string, string> = {};
  try {
    const term = encodeURIComponent(`${artist} ${album}`);
    const r = await fetch(
      `https://itunes.apple.com/search?term=${term}&entity=album&limit=10`,
    );
    if (!r.ok) return Response.json({ tracks });
    const found = (await r.json()).results ?? [];

    const target = norm(album);
    const wantArtist = norm(artist);
    const pick =
      found.find(
        (c: { collectionName?: string; artistName?: string }) =>
          norm(c.collectionName ?? "") === target &&
          norm(c.artistName ?? "").includes(wantArtist),
      ) ??
      found.find((c: { collectionName?: string }) =>
        norm(c.collectionName ?? "").includes(target),
      );
    if (!pick?.collectionId) return Response.json({ tracks });

    const songsRes = await fetch(
      `https://itunes.apple.com/lookup?id=${pick.collectionId}&entity=song&limit=200`,
    );
    if (!songsRes.ok) return Response.json({ tracks });
    const songs = ((await songsRes.json()).results ?? []).filter(
      (r: { wrapperType?: string }) => r.wrapperType === "track",
    );
    for (const s of songs) {
      if (s.trackName && s.previewUrl) tracks[norm(s.trackName)] = s.previewUrl;
    }
  } catch {
    return Response.json({ tracks });
  }

  if (Object.keys(tracks).length > 0) await writeCatalogueCache(sb, key, tracks);

  return Response.json({ tracks });
}
