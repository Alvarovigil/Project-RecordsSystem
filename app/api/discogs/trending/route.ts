import { rowsThroughOurCover } from "@/lib/cover";
import { NextRequest } from "next/server";
import { DAY_MS, readCatalogueCache, writeCatalogueCache } from "@/lib/catalogue-cache";
import { catalogueFor, rateLimitedResponse } from "@/lib/discogs-budget";
import { anniversaryYear, isRare, isSound, onePerArtist, tidyTitle } from "@/lib/catalogue-picks";
import { isCatalogueGenre } from "@/lib/doors";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

/**
 * What the world is chasing, and what somebody like you might want.
 *
 * Explorar had the club and nothing else: the racks people here have made and
 * the people who made them. That is the right heart for it and it is thin for
 * a young club — on a quiet week there is very little to look at.
 *
 * Discogs has the missing half, and not as a vanity metric. Every release
 * carries how many people **have** it and how many **want** it, filled in by
 * millions of collectors over twenty years, and the search endpoint will sort
 * by either. `want` descending is the closest thing this world has to a
 * genuine chart: it is not plays, it is not a label's marketing, it is how
 * many people have written a record down as something they are still looking
 * for. That is exactly the question this app is about.
 *
 * Two shapes, one query each:
 *
 * - **`year`** — the most wanted vinyl pressed this year. A chart of the
 *   present, which is what "en tendencia" has to mean or it is just a
 *   canon.
 * - **`genre`** — the most wanted of all time in one genre, for the "you
 *   might like" rail. Personal because the genre comes from the shelf of
 *   whoever is asking, not from a guess about them.
 *
 * - **`style`**, **`year`** and **`rare`** — what Explorar shows besides the
 *   chart (lib/catalogue-picks): the sound of the day, the records turning
 *   fifty, and the ones far more people want than have.
 *
 * Cached for six hours in the table the search already uses. Discogs allows
 * sixty requests a minute for this whole application; a rail that refetched
 * per visitor would spend the budget on something that changes daily at most.
 */
const token = () => process.env.DISCOGS_TOKEN;

const FRESH_MS = 6 * 3600 * 1000;

type Row = {
  id: number;
  title: string;
  year?: number;
  country?: string;
  thumb?: string;
  cover_image?: string;
  format?: string[];
  style?: string[];
  community?: { want?: number; have?: number };
};

/** lo que se pide al catálogo para cada lista, y cuánto vale la respuesta */
type Plan = { key: string; fresh: number; asks: Record<string, string>[]; keep?: (r: Row) => boolean; single?: boolean };

/** null: lo que piden no existe, y no se gasta una consulta en ello */
function planFor(params: URLSearchParams): Plan | null {
  const genre = params.get("genre")?.trim();
  const style = params.get("style")?.trim();
  const year = params.get("year")?.trim();
  const now = new Date();

  // los géneros del catálogo son quince y los sonidos, los de la lista: con
  // cualquier otro texto cada uno gastaría una consulta y una fila de memoria
  if (genre)
    return isCatalogueGenre(genre)
      ? { key: `wanted:genre:${genre.toLowerCase()}`, fresh: FRESH_MS, asks: [{ genre }] }
      : null;
  if (style)
    return isSound(style)
      ? {
          key: `wanted:style:${style.toLowerCase()}`,
          fresh: 7 * DAY_MS,
          asks: [{ style }],
          // entre sus dos primeros estilos: más abajo ya no es lo que suena
          keep: (r) => (r.style ?? []).slice(0, 2).includes(style),
          single: true,
        }
      : null;
  if (year)
    return year === String(anniversaryYear(now))
      ? { key: `wanted:pressed:${year}`, fresh: 7 * DAY_MS, asks: [{ year }], single: true }
      : null;
  if (params.has("rare"))
    return {
      key: "wanted:scarce",
      fresh: 7 * DAY_MS,
      asks: [{ genre: "Jazz" }, { genre: "Electronic" }, { genre: "Funk / Soul" }],
      keep: (r) => isRare(r.community?.want ?? 0, r.community?.have ?? 0),
      single: true,
    };
  const present = String(now.getFullYear());
  return { key: `wanted:year:${present}`, fresh: FRESH_MS, asks: [{ year: present }] };
}

export async function GET(req: NextRequest) {
  if (!token()) return Response.json({ results: [] });

  const plan = planFor(req.nextUrl.searchParams);
  if (!plan) return Response.json({ results: [] });

  const sb = getSupabaseAdminClient();
  const known = await readCatalogueCache<object[]>(sb, plan.key, plan.fresh);
  if (known) return Response.json({ results: rowsThroughOurCover(known), cached: true });

  const catalogue = catalogueFor("trending", req.headers);
  const rows: Row[] = [];
  for (const ask of plan.asks) {
    const query = new URLSearchParams({
      type: "release",
      format: "Vinyl",
      sort: "want",
      sort_order: "desc",
      // las que se filtran necesitan de dónde quitar
      per_page: plan.single ? "100" : "30",
      ...ask,
    });
    const found = await catalogue.get(`/database/search?${query}`);
    if (found.kind === "rate_limited") return rateLimitedResponse(found.retryAfter, { results: [] });
    if (found.kind !== "ok") return Response.json({ results: [] });
    rows.push(...((found.data as { results?: Row[] }).results ?? []));
  }
  if (plan.asks.length > 1)
    rows.sort((a, b) => (b.community?.want ?? 0) - (a.community?.want ?? 0));

  const seen = new Set<string>();
  const distinct = rows
    .filter((r) => plan.keep?.(r) ?? true)
    .map((r) => ({ ...r, title: tidyTitle(r.title ?? "") }))
    /**
     * One entry per record, not per pressing.
     *
     * A chart sorted by want is otherwise four copies of the same album at the
     * top — the original, the repress, the picture disc and the box — which
     * looks like a bug and hides four other records.
     */
    .filter((r) => {
      const k = r.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  const results = (plan.single ? onePerArtist(distinct) : distinct)
    .slice(0, 18)
    .map((r) => ({
      id: r.id,
      title: r.title,
      year: r.year,
      country: r.country,
      thumb: r.thumb,
      cover_image: r.cover_image,
      format: r.format,
      want: r.community?.want ?? 0,
      have: r.community?.have ?? 0,
    }));

  if (results.length) await writeCatalogueCache(sb, plan.key, results);

  return Response.json({ results: rowsThroughOurCover(results) });
}
