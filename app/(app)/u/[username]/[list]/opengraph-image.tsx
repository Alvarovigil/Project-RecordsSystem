import type { ListWithRecord } from "@/lib/data/types";
import { listTitleFor } from "@/lib/list-title";
import { ogCard, OG_SIZE, OG_TYPE } from "@/lib/og/card";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const alt = "Un rack en Rackr Club";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

/** A shared rack arrives with its name, its size, whose it is and its sleeves. */
export default async function Image(props: { params: Promise<{ username: string; list: string }> }) {
  const params = await props.params;
  const supabase = await getSupabaseServerClient();
  const { data: profile } = (await supabase
    ?.from("profiles")
    .select("id, display_name")
    .eq("username", params.username)
    .maybeSingle()) ?? { data: null };

  // solo los públicos: esta imagen se queda guardada donde se comparte
  const { data: list } = profile
    ? await supabase!
        .from("lists")
        .select("id, title, kind, description, item_count")
        .eq("owner_id", profile.id)
        .eq("slug", params.list)
        .eq("visibility", "public")
        .maybeSingle()
    : { data: null };

  if (!profile || !list) return ogCard({ title: "Un rack en Rackr Club", missing: true });

  const { data: items } = await supabase!
    .from("list_items")
    .select("releases(cover_url)")
    .eq("list_id", list.id)
    .order("position")
    .limit(4);

  const who = profile.display_name || `@${params.username}`;
  const discs = `${list.item_count} ${list.item_count === 1 ? "disco" : "discos"}`;
  return ogCard({
    title: listTitleFor(
      { title: list.title, kind: list.kind, owner: { displayName: who } as ListWithRecord["owner"] },
      false,
    ),
    note: list.description,
    // a collection already says whose it is
    foot: list.kind === "collection" ? discs : `${discs} · ${who}`,
    covers: ((items ?? []) as any[]).map((i) => i.releases?.cover_url),
  });
}
