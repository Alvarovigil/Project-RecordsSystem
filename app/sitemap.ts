import type { MetadataRoute } from "next";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { SITE_URL } from "@/lib/site";

export const revalidate = 3600;

/** The landing, plus every public profile, rack and the records in them. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base: MetadataRoute.Sitemap = [
    { url: SITE_URL, priority: 1 },
    { url: `${SITE_URL}/explorar`, priority: 0.6 },
    { url: `${SITE_URL}/instalar`, priority: 0.6 },
  ];

  const supabase = await getSupabaseServerClient();
  if (!supabase) return base;

  const [profiles, lists, records] = await Promise.all([
    supabase.from("profiles").select("username").order("created_at").limit(1000),
    supabase
      .from("lists")
      // the owner's key by name: lists also reach profiles through likes,
      // follows and collaborators, and without it the query is ambiguous,
      // fails, and every rack silently disappears from here
      .select("slug, updated_at, profiles!lists_owner_id_fkey!inner(username)")
      .eq("visibility", "public")
      .gt("item_count", 0)
      .order("updated_at", { ascending: false })
      .limit(1000),
    supabase
      .from("releases")
      .select("slug, list_items!inner(lists!inner(visibility))")
      .eq("list_items.lists.visibility", "public")
      .order("created_at", { ascending: false })
      .limit(1000),
  ]);
  for (const { error } of [profiles, lists, records]) {
    if (error) console.error("[sitemap]", error.message);
  }

  return [
    ...base,
    ...((profiles.data ?? []) as any[]).map((p) => ({
      url: `${SITE_URL}/u/${p.username}`,
      priority: 0.7,
    })),
    ...((lists.data ?? []) as any[]).map((l) => ({
      url: `${SITE_URL}/u/${l.profiles.username}/${l.slug}`,
      lastModified: l.updated_at,
      priority: 0.5,
    })),
    ...((records.data ?? []) as any[]).map((r) => ({
      url: `${SITE_URL}/disco/${encodeURIComponent(r.slug)}`,
      priority: 0.4,
    })),
  ];
}
