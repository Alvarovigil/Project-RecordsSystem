import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { houseRacks } from "@/lib/house-racks";
import Landing from "@/components/Landing";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, shareCard } from "@/lib/site";

export const dynamic = "force-dynamic";

// title and description come from the layout; this adds the one address
export const metadata = shareCard("/", `${SITE_NAME} — ${SITE_TAGLINE}`, SITE_DESCRIPTION);

/**
 * The door. Signed in you go straight to your shelf (proxy.ts, before this
 * page is even asked for); signed out you get the landing — and nothing of the 3D engine is even downloaded, because the app
 * lives on its own route with its own bundle.
 */
export default async function Home(
  props: {
    searchParams: Promise<{ auth?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  if (!isSupabaseConfigured) redirect("/coleccion");

  // Google sent you back without a session (see app/auth/callback): say so,
  // instead of showing the landing again as if nothing had been tried.
  return (
    <div className="shape-touch contents">
      <Landing authFailed={searchParams.auth === "error"} racks={await houseRacks()} />
    </div>
  );
}
