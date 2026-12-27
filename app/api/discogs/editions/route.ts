import { NextRequest } from "next/server";
import { catalogueFor, rateLimitedResponse } from "@/lib/discogs-budget";
import { editionsOf, knownEditions } from "@/lib/editions";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

/**
 * Las otras ediciones de un disco.
 *
 * El catálogo agrupa todas las prensadas de un álbum: la original, la española
 * con otra funda, la reedición en vinilo azul. Quien tiene el disco en las
 * manos casi nunca tiene la que el catálogo eligió por defecto, y la ficha
 * describe entonces un objeto que no es el suyo. Se guarda un mes.
 */
const NONE = { editions: [], total: 0, unavailable: true };

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id")?.trim();
  if (!id || !/^\d{1,12}$/.test(id)) return Response.json({ error: "id required" }, { status: 400 });

  const sb = getSupabaseAdminClient();
  const known = await knownEditions(sb, id);
  if (known) return Response.json({ ...known, cached: true });
  if (!process.env.DISCOGS_TOKEN) return Response.json(NONE);

  const catalogue = catalogueFor("editions", req.headers);
  const release = await catalogue.get(`/releases/${id}`, 86400);
  if (release.kind === "rate_limited") return rateLimitedResponse(release.retryAfter, NONE);
  if (release.kind !== "ok") return Response.json(NONE);

  const all = await editionsOf(catalogue, sb, id, release.data);
  if (!all) return Response.json(NONE);
  return "retryAfter" in all ? rateLimitedResponse(all.retryAfter, NONE) : Response.json(all);
}
