import { createClient } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { DAY_MS, readCatalogueCache, writeCatalogueCache } from "@/lib/catalogue-cache";
import { clientKey, clientRequestWait, rateLimitedResponse } from "@/lib/discogs-budget";
import { hearRecord, playable, type Found, type Heard } from "@/lib/hear-record";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "@/lib/supabase/env";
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

/** lo más que espera quien ha pulsado, entre todas las preguntas */
const LONGEST = 12_000;

const asker = () => {
  const whole = AbortSignal.timeout(LONGEST);
  return async (path: string): Promise<Found[]> => {
    const r = await fetch(`https://itunes.apple.com/${path}`, {
      signal: AbortSignal.any([whole, AbortSignal.timeout(5000)]),
    });
    // «ahora no» no es «no hay»: quien pregunta tiene que poder volver a probar
    if (!r.ok) throw new Error(`preview ${r.status}`);
    return (await r.json()).results ?? [];
  };
};

/**
 * Los títulos del disco, con los que se comprueba que una canción es suya.
 *
 * El número de quien llama solo decide qué fragmentos se le ofrecen a él; no
 * cambia nada de lo que se guarda para todos.
 */
async function songsOf(id: string | null): Promise<string[]> {
  if (!id || !/^\d{1,12}$/.test(id) || !isSupabaseConfigured) return [];
  const titles = (list: unknown) =>
    (Array.isArray(list) ? list : []).map((t: { title?: string }) => t?.title ?? "").filter(Boolean);
  const anyone = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data } = await anyone.from("releases").select("tracklist").eq("discogs_id", id).limit(1);
  const kept = titles(data?.[0]?.tracklist);
  if (kept.length) return kept;
  // uno que no es de nadie: su ficha, si alguien la ha abierto
  const sb = getSupabaseAdminClient();
  const specs = await Promise.all(
    ["", ":album"].map((kind) => readCatalogueCache<{ tracklist?: unknown }>(sb, `specs:v6:${id}${kind}`, 30 * DAY_MS)),
  );
  return specs.flatMap((s) => titles(s?.tracklist));
}

export async function GET(req: NextRequest) {
  const ask = req.nextUrl.searchParams;
  const artist = ask.get("artist")?.trim().slice(0, 200);
  const album = ask.get("album")?.trim().slice(0, 200);
  /* `listen=1`: no la lista, sino algo que suene; `n`, el que toca si los
     anteriores no han cargado (ver lib/record-sound). Un 404 es «no hay»; si
     ahora mismo no se puede saber, 429 o 503. */
  const listen = ask.get("listen") === "1";
  const nth = Math.max(0, Number(ask.get("n")) || 0);
  const answer = async (heard: Heard, extra = {}) => {
    if (!listen) return Response.json({ tracks: heard.tracks, whole: heard.whole, ...extra });
    const songs = heard.whole && !heard.near ? [] : await songsOf(ask.get("id"));
    const url = playable(heard, album ?? "", songs)[nth];
    return url
      ? new Response(null, {
          status: 307,
          headers: {
            Location: `/api/preview?url=${encodeURIComponent(url)}`,
            "Cache-Control": "private, max-age=3600",
          },
        })
      : new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  };
  const nothing: Heard = { tracks: {}, whole: false };
  if (!artist || !album) return answer(nothing);

  // v4: la v3 no encontraba las ediciones con apellido
  const key = `tracks:v4:${JSON.stringify([artist, album]).toLowerCase()}`;
  // lo que no se encuentra se vuelve a buscar al día siguiente
  const missing = `none:${key}`;
  const sb = getSupabaseAdminClient();
  const known =
    (await readCatalogueCache<Heard>(sb, key, 30 * DAY_MS)) ?? (await readCatalogueCache<Heard>(sb, missing, DAY_MS));
  if (known) return answer(known, { cached: true });

  // no gasta catálogo, pero cada pregunta nueva deja una fila
  const wait = clientRequestWait("preview", clientKey(req.headers));
  if (wait > 0) return rateLimitedResponse(wait, { tracks: {} });

  let heard: Heard;
  try {
    heard = await hearRecord(asker(), artist, album);
  } catch {
    if (!listen) return answer(nothing, { failed: true });
    return new Response(null, { status: 503, headers: { "Retry-After": "30", "Cache-Control": "no-store" } });
  }
  await writeCatalogueCache(sb, Object.keys(heard.tracks).length > 0 ? key : missing, heard);
  return answer(heard);
}
