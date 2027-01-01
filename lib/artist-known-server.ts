import { cache } from "react";
import { headers } from "next/headers";
import data from "@/data/vinilos.json";
import type { Vinyl } from "@/lib/types";
import { findArtist, isNobody } from "@/lib/artist";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import {
  catalogueFetch,
  catalogueWaitSeconds,
  clientCallWait,
  clientKey,
  spendClientCalls,
} from "@/lib/discogs-budget";
import {
  type ArtistKnown,
  isPlainSlug,
  knownCacheFresh,
  likePatternForSlug,
  nameFromSlug,
  nameAmong,
  verdictFromCatalogue,
} from "@/lib/artist-known";

/**
 * ¿Hay alguien detrás de `/artista/<slug>`? Solo en el servidor.
 *
 * De lo más barato a lo más caro, y parando en el primer «sí»:
 *
 * 1. La estantería de ejemplo que viaja con la aplicación.
 * 2. Los discos de la base: alguien tiene uno suyo.
 * 3. Lo que ya se averiguó otra vez (un sí vale un mes; un no, un día).
 * 4. Una búsqueda de artistas en el catálogo — una consulta, y solo si el
 *    minuto y la parte de quien pregunta dan para ella.
 *
 * Cualquier cosa que no sea un «no» claro del catálogo — un límite, un fallo,
 * una base que no contesta, un nombre parecido — es «doubt», y la página se
 * enseña como hasta ahora.
 *
 * `cache`: el título de la pestaña y la página preguntan lo mismo en la misma
 * visita, y tiene que costar una sola vez.
 */
const DOUBT: ArtistKnown = { verdict: "doubt", name: null };

export const resolveArtist = cache(
  async (slug: string): Promise<ArtistKnown> => (await artistAtHand(slug)) ?? askCatalogue(slug),
);

/**
 * Lo que se sabe sin salir a preguntar fuera; nulo si solo lo sabe el catálogo.
 *
 * Por esto sí espera la página: son dos lecturas de la base, a la vez. Lo de
 * fuera puede tardar tres segundos, y por eso va aparte.
 */
export const artistAtHand = cache(async (slug: string): Promise<ArtistKnown | null> => {
  // «artista» es el slug de relleno de un nombre sin letras latinas («!!!»,
  // 坂本龍一): no dice quién es, así que no se le puede negar a nadie
  if (slug === "artista") return DOUBT;
  // una dirección desmesurada no es un nombre: ni se consulta ni se niega
  if (slug.length > 80 || slug.split("-").filter(Boolean).length > 8) return DOUBT;
  // un recopilatorio no lo firma nadie: «Various» no tiene página
  if (isNobody(nameFromSlug(slug))) return { verdict: "unknown", name: null };
  const sample = findArtist(data as Vinyl[], slug);
  if (sample) return { verdict: "known", name: sample.name };

  const sb = getSupabaseAdminClient();
  // sin base, la biblioteca vive solo en el navegador: aquí no se puede saber
  if (!sb) return DOUBT;
  const pattern = likePatternForSlug(slug);
  const held = pattern ? sb.from("releases").select("artist").ilike("artist", pattern).limit(200) : null;
  const before = sb.from("discogs_search_cache").select("results, created_at").eq("query", cacheKeyOf(slug)).maybeSingle();
  try {
    const [inBase, hit] = await Promise.all([held, before]);
    if (inBase?.error) return DOUBT;
    const name = nameAmong((inBase?.data ?? []).map((r) => String(r.artist ?? "")), slug);
    if (name) return { verdict: "known", name };
    // sin caché se sigue preguntando
    const kept = hit.data?.results as { known?: boolean; name?: string | null } | null;
    const known = kept?.known;
    if (typeof known === "boolean" && knownCacheFresh(known, hit.data!.created_at) && (!known || kept?.name)) {
      return { verdict: known ? "known" : "unknown", name: kept?.name ?? null };
    }
  } catch {
    return DOUBT;
  }
  return null;
});

const cacheKeyOf = (slug: string) => `artistknown:${slug}`;

/** Una búsqueda de artistas en el catálogo, si el minuto da para ella. */
async function askCatalogue(slug: string): Promise<ArtistKnown> {
  const sb = getSupabaseAdminClient();
  if (!sb) return DOUBT;
  // sin catálogo, sin minuto o un slug que no salió de un enlace nuestro: duda
  if (!process.env.DISCOGS_TOKEN || !isPlainSlug(slug)) return DOUBT;
  if (catalogueWaitSeconds() > 0) return DOUBT;
  const who = clientKey(await headers());
  if (clientCallWait(who) > 0) return DOUBT;
  spendClientCalls(who);

  const url = new URL("https://api.discogs.com/database/search");
  url.searchParams.set("type", "artist");
  url.searchParams.set("per_page", "25");
  url.searchParams.set("q", nameFromSlug(slug));
  // si el catálogo tarda, se queda sin saber
  const r = await catalogueFetch(url, { revalidate: 3600, signal: AbortSignal.timeout(3000) });
  if (r.kind !== "ok") return DOUBT;
  const titles = ((r.data as { results?: { title?: string }[] })?.results ?? []).map((x) =>
    String(x.title ?? ""),
  );
  const verdict = verdictFromCatalogue(titles, slug);
  const name = nameAmong(titles, slug);

  if (verdict !== "doubt") {
    void sb
      .from("discogs_search_cache")
      .upsert(
        { query: cacheKeyOf(slug), results: { known: verdict === "known", name }, created_at: new Date().toISOString() },
        { onConflict: "query" },
      )
      .then(
        () => {},
        () => {},
      );
  }
  return { verdict, name };
}
