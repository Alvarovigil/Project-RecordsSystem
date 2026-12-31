import { notFound } from "next/navigation";
import ProfileView from "@/components/community/ProfileView";
import { getUserByHandle } from "@/lib/community";
import { DEMO_PROFILE } from "@/lib/demo";
import { OFFICIAL_ABOUT, isOfficial } from "@/lib/official";
import { profileByHandle } from "@/lib/public-pages-server";
import { SITE_NAME, shareCard } from "@/lib/site";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

/** Shared links should show who they lead to. */
export async function generateMetadata(props: { params: Promise<{ username: string }> }) {
  const params = await props.params;
  const data = await profileByHandle(params.username);

  // nobody here: the page says so, and the tab must not name the sample person
  if (isSupabaseConfigured && !data && params.username !== DEMO_PROFILE.username) return { title: "Perfil" };

  const fallback = getUserByHandle(params.username);
  const name = data?.display_name || data?.username || (fallback?.name ?? DEMO_PROFILE.displayName);

  const description = isOfficial(data?.id) ? OFFICIAL_ABOUT : `La colección de vinilos de ${name}.`;
  // the stored spelling: /u/Ana and /u/ana open the same profile
  const handle = data?.username ?? params.username;
  const title = `${name} (@${handle})`;
  return {
    // the house account already says the name; «· Rackr Club» would say it twice
    title: name === SITE_NAME ? { absolute: title } : title,
    description,
    ...shareCard(`/u/${handle}`, title, description),
  };
}

/**
 * A public profile: who someone is, and what they've built.
 *
 * The server's only job here is to answer "does this handle exist, and what is
 * its id" — everything after that is one client view shared by you, by a real
 * account and by the placeholder community. There used to be a separate
 * component per case, and they had already drifted apart.
 */
export default async function ProfilePage(props: { params: Promise<{ username: string }> }) {
  const params = await props.params;
  const data = await profileByHandle(params.username);
  if (data) {
    return (
      <ProfileView
        profileId={data.id}
        initialProfile={{
          id: data.id,
          username: data.username,
          displayName: data.display_name,
          avatarUrl: data.avatar_url,
          verified: Boolean(data.verified),
        }}
      />
    );
  }

  // No row: either the preview collector — who lives in the visitor's browser
  // and never in a table — or someone from the placeholder community. Both are
  // real destinations, and a demo whose links 404 teaches the wrong lesson.
  if (params.username === DEMO_PROFILE.username) {
    return <ProfileView profileId={DEMO_PROFILE.id} initialProfile={DEMO_PROFILE} />;
  }
  // The placeholder community only exists where there is no real one: with
  // accounts behind the site, an invented person at a real address is a lie.
  const demo = isSupabaseConfigured ? null : getUserByHandle(params.username);
  if (demo) {
    return (
      <ProfileView
        profileId={demo.id}
        initialProfile={{
          id: demo.id,
          username: demo.handle,
          displayName: demo.name,
          avatarUrl: null,
        }}
      />
    );
  }
  notFound();
}
