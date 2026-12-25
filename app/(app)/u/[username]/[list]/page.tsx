import { notFound } from "next/navigation";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import ListView from "@/components/community/ListView";
import { getUserByHandle } from "@/lib/community";
import { DEMO_PROFILE } from "@/lib/demo";
import { SITE_NAME, shareCard } from "@/lib/site";

export const dynamic = "force-dynamic";

/** A shared list should arrive with its name, its owner and a cover. */
export async function generateMetadata(
  props: {
    params: Promise<{ username: string; list: string }>;
  }
) {
  const params = await props.params;
  const supabase = await getSupabaseServerClient();
  if (!supabase) return { title: SITE_NAME };

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, display_name")
    .eq("username", params.username)
    .maybeSingle();
  if (!profile) return { title: SITE_NAME };

  const { data: list } = await supabase
    .from("lists")
    .select("title, kind, description, item_count")
    .eq("owner_id", profile.id)
    .eq("slug", params.list)
    .maybeSingle();
  if (!list) return { title: SITE_NAME };

  const owner = profile.display_name || `@${profile.username}`;
  // «Mi Colección» is the owner's name for it; in a link it is «Colección de Ana»
  const collection = list.kind === "collection";
  const title = collection ? `Colección de ${owner}` : `${list.title} — ${owner}`;
  const discs = `${list.item_count} ${list.item_count === 1 ? "disco" : "discos"}`;
  const description =
    list.description ||
    (collection ? `${discs} de vinilo en la colección de ${owner}.` : `${discs} en este rack de ${owner}.`);
  return {
    // the house's own racks already end in the name
    title: owner === SITE_NAME ? { absolute: title } : title,
    description,
    ...shareCard(`/u/${profile.username}/${params.list}`, title, description),
  };
}

/**
 * A public list: the page you land on from the bridge, and the one you share.
 *
 * The server resolves who and which; one client view renders it, whether the
 * list belongs to a real account, to you, or to the placeholder community.
 */
export default async function ListPage(
  props: {
    params: Promise<{ username: string; list: string }>;
  }
) {
  const params = await props.params;
  const supabase = await getSupabaseServerClient();

  if (supabase) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("id, username, display_name, avatar_url")
      .eq("username", params.username)
      .maybeSingle();

    if (profile) {
      const { data: list } = await supabase
        .from("lists")
        .select("id, title, kind, description, item_count")
        .eq("owner_id", profile.id)
        .eq("slug", params.list)
        .maybeSingle();
      if (!list) notFound();
      return (
        <ListView
          listId={list.id}
          ownerId={profile.id}
          slug={params.list}
          initial={{
            title: list.title,
            // so a visitor reads «Colección de Ana» from the first paint
            kind: list.kind,
            description: list.description,
            itemCount: list.item_count,
            owner: {
              id: profile.id,
              username: profile.username,
              displayName: profile.display_name,
              avatarUrl: profile.avatar_url,
            },
          }}
        />
      );
    }
  }

  // The preview collector and the placeholder community both live in the
  // visitor's browser. Every link in the demo has to lead somewhere.
  if (params.username === DEMO_PROFILE.username) {
    return <ListView ownerId={DEMO_PROFILE.id} slug={params.list} />;
  }
  // The placeholder community only exists where there is no real one: with
  // accounts behind the site, an invented person at a real address is a lie.
  const demo = supabase ? null : getUserByHandle(params.username);
  if (demo) return <ListView ownerId={demo.id} slug={params.list} />;
  notFound();
}
