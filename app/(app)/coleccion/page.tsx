import { Suspense } from "react";
import ShelfDoor from "@/components/ShelfDoor";
import { ShelfLoading } from "@/components/mobile/BootScreen";

export const metadata = {
  title: "Tu colección",
  // your own shelf is nobody else's business
  robots: { index: false },
};

/**
 * Your own shelf, or the sample one without an account: `ShelfDoor` knows which
 * in the browser. That leaves nothing to ask on the server, so the page is
 * static — it opens at once, and links to it arrive already fetched.
 */
export default function ShelfPage() {
  return (
    <Suspense fallback={<ShelfLoading />}>
      <ShelfDoor />
    </Suspense>
  );
}
