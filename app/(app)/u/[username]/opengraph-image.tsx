import { ogCard, OG_SIZE, OG_TYPE } from "@/lib/og/card";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const alt = "Un perfil en Rackr Club";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

/** A shared profile arrives with the person's name and their latest sleeves. */
export default async function Image(props: { params: Promise<{ username: string }> }) {
  const { username } = await props.params;
  const supabase = await getSupabaseServerClient();
  const { data: profile } = (await supabase
    ?.from("profiles")
    .select("id, username, display_name, bio")
    .eq("username", username)
    .maybeSingle()) ?? { data: null };

  if (!profile) return ogCard({ title: "Un perfil en Rackr Club", missing: true });

  const { data: collection } = await supabase!
    .from("lists")
    .select("id, item_count")
    .eq("owner_id", profile.id)
    .eq("kind", "collection")
    .eq("visibility", "public")
    .limit(1)
    .maybeSingle();

  const { data: items } = collection
    ? await supabase!
        .from("list_items")
        .select("releases(cover_url)")
        .eq("list_id", collection.id)
        .order("added_at", { ascending: false })
        .limit(4)
    : { data: null };

  const count = collection?.item_count ?? 0;
  return ogCard({
    title: profile.display_name || profile.username,
    subtitle: `@${profile.username}`,
    note: profile.bio,
    foot: count ? `${count} ${count === 1 ? "disco" : "discos"}` : null,
    covers: ((items ?? []) as any[]).map((i) => i.releases?.cover_url),
  });
}
