import { NextRequest } from "next/server";
import { DAY_MS, readCatalogueCache, writeCatalogueCache } from "@/lib/catalogue-cache";
import { catalogueFor, rateLimitedResponse } from "@/lib/discogs-budget";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

/**
 * Las otras ediciones de un disco.
 *
 * El catálogo agrupa todas las prensadas de un álbum bajo un «master»: la
 * original, la española con otra funda, la reedición de 180 gramos. Quien
 * tiene el disco en las manos casi nunca tiene la que el catálogo eligió por
 * defecto, y la ficha describe entonces un objeto que no es el suyo.
 *
 * Devuelve la lista entera (hasta 100), ordenada por fecha, con lo que hace
 * falta para reconocer la tuya de un vistazo: año, país, sello, número de
 * catálogo y formato. Se guarda un mes: las ediciones de un disco no cambian.
 */
const token = () => process.env.DISCOGS_TOKEN;

export type Edition = {
  id: number;
  year: string | null;
  country: string | null;
  label: string | null;
  catno: string | null;
  format: string | null;
  thumb: string | null;
};

const proxied = (url: string | undefined | null) =>
  url && !url.includes("spacer.gif") ? `/api/cover?url=${encodeURIComponent(url)}` : null;

/** «Vinyl, LP, Album, Reissue, 180g» → «LP · Reissue · 180g»: lo de vinilo se da por hecho */
function tidyFormat(f: string | undefined | null): string | null {
  if (!f) return null;
  const parts = f
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s && !/^(vinyl|album)$/i.test(s));
  return parts.length ? parts.join(" · ") : null;
}

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id")?.trim();
  if (!id || !/^\d+$/.test(id)) return Response.json({ error: "id required" }, { status: 400 });

  const key = `editions:v1:${id}`;
  const sb = getSupabaseAdminClient();
  const known = await readCatalogueCache<object>(sb, key, 30 * DAY_MS);
  if (known) return Response.json({ ...known, cached: true });

  if (!token()) return Response.json({ editions: [], total: 0, unavailable: true });

  const catalogue = catalogueFor("editions", req.headers);
  const found = await catalogue.get(`/releases/${id}`, 86400);
  if (found.kind === "rate_limited")
    return rateLimitedResponse(found.retryAfter, { editions: [], total: 0, unavailable: true });
  if (found.kind !== "ok") return Response.json({ editions: [], total: 0, unavailable: true });
  const release = found.data as any;

  const own: Edition = {
    id: Number(id),
    year: release.released ? String(release.released).slice(0, 4) : release.year ? String(release.year) : null,
    country: release.country ?? null,
    label: release.labels?.[0]?.name?.replace(/\s\(\d+\)$/, "") ?? null,
    catno: release.labels?.[0]?.catno ?? null,
    format: tidyFormat(
      (release.formats ?? [])
        .flatMap((f: { name?: string; descriptions?: string[] }) => [f.name, ...(f.descriptions ?? [])])
        .join(", "),
    ),
    thumb: proxied(release.thumb ?? release.images?.[0]?.uri150),
  };

  if (!release.master_id) {
    return Response.json({ editions: [own], total: 1 });
  }

  const more = await catalogue.get(
    `/masters/${Number(release.master_id)}/versions?per_page=100&sort=released&sort_order=asc`,
    86400,
  );
  // solo la tuya no es «no hay más»: se dice que no se ha podido mirar
  if (more.kind === "rate_limited")
    return rateLimitedResponse(more.retryAfter, { editions: [], total: 0, unavailable: true });
  const versions = more.kind === "ok" ? (more.data as any) : null;
  const rows = ((versions?.versions ?? []) as {
    id?: number;
    released?: string;
    country?: string;
    label?: string;
    catno?: string;
    format?: string;
    major_formats?: string[];
    thumb?: string;
  }[])
    // solo vinilo: Rackr es una estantería de discos, no de CD ni de casetes
    .filter((v) => v.id && (v.major_formats ?? []).some((f) => /vinyl/i.test(f)))
    .map<Edition>((v) => ({
      id: Number(v.id),
      year: v.released ? v.released.slice(0, 4) : null,
      country: v.country || null,
      label: v.label ? v.label.replace(/\s\(\d+\)$/, "") : null,
      catno: v.catno && v.catno !== "none" ? v.catno : null,
      format: tidyFormat(v.format),
      thumb: proxied(v.thumb),
    }));

  const editions = rows.some((r) => r.id === own.id) ? rows : [own, ...rows];
  const payload = { editions, total: versions?.pagination?.items ?? editions.length };

  if (versions) await writeCatalogueCache(sb, key, payload);
  return Response.json(payload);
}
