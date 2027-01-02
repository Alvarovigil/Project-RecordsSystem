import { getSupabaseAdminClient } from "@/lib/supabase/server";
import {
  contains, oneOf, pageOf, readPage, readSearch, viewHref,
  type Get, type Page,
} from "./reads";

/** Los racks de la gente. Las colecciones y los deseos no son racks, y aquí no salen. */
export const RACK_VISIBILITY = { publicos: "Públicos", enlace: "Con enlace", privados: "Privados" } as const;
const IN_DB = { publicos: "public", enlace: "unlisted", privados: "private" } as const;

export type RackFilters = { search: string; seen: keyof typeof RACK_VISIBILITY | null; page: number };

export function readRackFilters(get: Get): RackFilters {
  return { search: readSearch(get("q")), seen: oneOf(get("ver"), RACK_VISIBILITY), page: readPage(get("pagina")) };
}

export const racksHref = ({ search, seen, page }: RackFilters) =>
  viewHref("/admin/racks", { q: search, ver: seen, pagina: page });

export type Rack = {
  id: string;
  title: string;
  slug: string;
  visibility: "public" | "unlisted" | "private";
  records: number;
  createdAt: string;
  owner: { id: string; username: string };
};

export async function listRacks({ search, seen, page }: RackFilters): Promise<Page<Rack>> {
  const sb = getSupabaseAdminClient();
  if (!sb) return { state: "failed" };
  const which = (columns: string) => {
    let q = sb.from("lists").select(columns, { count: "exact" }).eq("kind", "custom");
    if (search) q = q.ilike("title", contains(search));
    if (seen) q = q.eq("visibility", IN_DB[seen]);
    return q;
  };
  return pageOf<any, Rack>(
    "racks",
    page,
    which("id").limit(1),
    (from, to) =>
      which("id, title, slug, visibility, item_count, created_at, owner:profiles!owner_id(id, username)")
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    (rows) =>
      rows.map((r) => ({
        id: r.id,
        title: r.title,
        slug: r.slug,
        visibility: r.visibility,
        records: r.item_count,
        createdAt: r.created_at,
        owner: r.owner,
      })),
  );
}

/**
 * Ocultar y borrar, solo racks: la colección y los deseos de alguien no se
 * tocan desde aquí aunque llegue su id. `true` solo si la base lo ha hecho.
 *
 * No hay «publicar»: enseñar un rack lo decide su dueño, y nadie más.
 */
export async function hideRack(id: string): Promise<boolean> {
  const sb = getSupabaseAdminClient();
  if (!sb) return false;
  const { data, error } = await sb
    .from("lists")
    .update({ visibility: "private" })
    .eq("id", id)
    .eq("kind", "custom")
    .select("id");
  if (error) console.error("panel, ocultar un rack:", error.code, error.message);
  return !error && data.length === 1;
}

export async function deleteRack(id: string): Promise<boolean> {
  const sb = getSupabaseAdminClient();
  if (!sb) return false;
  const { data, error } = await sb.from("lists").delete().eq("id", id).eq("kind", "custom").select("id");
  if (error) console.error("panel, borrar un rack:", error.code, error.message);
  return !error && data.length === 1;
}
