import { Suspense } from "react";
import ShelfApp from "@/components/ShelfApp";
import { ShelfLoading } from "@/components/mobile/BootScreen";
import { FAKE_SESSION } from "@/lib/dev-session";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata = {
  title: "Tu colección",
  // your own shelf is nobody else's business
  robots: { index: false },
};

/**
 * Your own shelf. Without a session nobody gets here: proxy.ts sends them to
 * the door first. That leaves nothing to ask on the server, so the page is
 * static — it opens at once, and links to it arrive already fetched.
 */
export default function ShelfPage() {
  return (
    <Suspense fallback={<ShelfLoading path="/coleccion" />}>
      {/* the fake session browses the placeholder shelf, not a Supabase one */}
      <ShelfApp authenticated={isSupabaseConfigured && !FAKE_SESSION} />
    </Suspense>
  );
}
