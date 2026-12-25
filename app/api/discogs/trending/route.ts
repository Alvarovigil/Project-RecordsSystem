import { rowsThroughOurCover } from "@/lib/cover";
import { NextRequest } from "next/server";
import { readCatalogueCache, writeCatalogueCache } from "@/lib/catalogue-cache";
import { catalogueFor, rateLimitedResponse } from "@/lib/discogs-budget";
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
  community?: { want?: number; have?: number };
};

export async function GET(req: NextRequest) {
  if (!token()) return Response.json({ results: [] });

  const genre = req.nextUrl.searchParams.get("genre")?.trim() || null;
  // los géneros del catálogo son quince; con cualquier otro texto no hay nada
  // que buscar, y cada uno gastaría una consulta y una fila de la memoria
  if (genre && !isCatalogueGenre(genre)) return Response.json({ results: [] });
  const year = new Date().getFullYear();
  const key = genre ? `wanted:genre:${genre.toLowerCase()}` : `wanted:year:${year}`;

  const sb = getSupabaseAdminClient();
  const known = await readCatalogueCache<object[]>(sb, key, FRESH_MS);
  if (known) return Response.json({ results: rowsThroughOurCover(known), cached: true });

  const query = new URLSearchParams({
    type: "release",
    format: "Vinyl",
    sort: "want",
    sort_order: "desc",
    per_page: "30",
    ...(genre ? { genre } : { year: String(year) }),
  });
  const found = await catalogueFor("trending", req.headers).get(`/database/search?${query}`);
  if (found.kind === "rate_limited") return rateLimitedResponse(found.retryAfter, { results: [] });
  if (found.kind !== "ok") return Response.json({ results: [] });
  const rows = (found.data as { results?: Row[] }).results ?? [];

  const clean = (s: string) => s.replace(/\s\(\d+\)/g, "");
  const seen = new Set<string>();
  const results = rows
    /**
     * One entry per record, not per pressing.
     *
     * A chart sorted by want is otherwise four copies of the same album at the
     * top — the original, the repress, the picture disc and the box — which
     * looks like a bug and hides four other records.
     */
    .filter((r) => {
      const k = clean(r.title ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, 18)
    .map((r) => ({
      id: r.id,
      title: clean(r.title ?? ""),
      year: r.year,
      country: r.country,
      thumb: r.thumb,
      cover_image: r.cover_image,
      format: r.format,
      want: r.community?.want ?? 0,
      have: r.community?.have ?? 0,
    }));

  if (results.length) await writeCatalogueCache(sb, key, results);

  return Response.json({ results: rowsThroughOurCover(results) });
}
