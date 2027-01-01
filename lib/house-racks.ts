import { createClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import { OFFICIAL_ID } from "@/lib/official";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "@/lib/supabase/env";

/** Un rack de Rackr Club, con lo justo para enseñarlo en la portada. */
export type HouseRack = { title: string; href: string; count: number; covers: string[] };

/** los que caben en la frase, y cuántos se piden */
const TITLE_MAX = 30;
const SHOWN = 8;

/**
 * Los racks públicos de Rackr Club, los últimos primero.
 *
 * Se leen como los leería cualquiera sin cuenta, y una vez por hora para todo el
 * mundo: la portada no espera a la base de datos en cada visita. Si falla no se
 * guarda nada y la portada va sin ellos.
 */
const read = unstable_cache(
  async (): Promise<HouseRack[]> => {
    const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await sb
      .from("lists")
      .select("title, slug, item_count, profiles!lists_owner_id_fkey(username), list_items(position, releases(cover_url))")
      .eq("owner_id", OFFICIAL_ID)
      .eq("visibility", "public")
      .eq("kind", "custom")
      .order("created_at", { ascending: false })
      .order("position")
      .order("position", { referencedTable: "list_items" })
      .limit(8, { referencedTable: "list_items" })
      .limit(24)
      .abortSignal(AbortSignal.timeout(3000));
    if (error) throw error;
    type Row = {
      title: string;
      slug: string;
      item_count: number;
      profiles: { username: string } | null;
      list_items: { releases: { cover_url: string | null } | null }[];
    };
    return (data as unknown as Row[])
      .map((l) => ({
        title: l.title,
        href: `/u/${l.profiles?.username}/${l.slug}`,
        count: l.item_count,
        covers: l.list_items.flatMap((i) => i.releases?.cover_url ?? []).slice(0, 4),
      }))
      .filter((l) => l.covers.length === 4 && l.title.length <= TITLE_MAX)
      .slice(0, SHOWN);
  },
  ["racks-de-la-casa"],
  { revalidate: 3600 },
);

export async function houseRacks(): Promise<HouseRack[]> {
  if (!isSupabaseConfigured) return [];
  return read().catch(() => []);
}
