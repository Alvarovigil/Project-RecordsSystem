import { Suspense } from "react";
import ShelfApp from "@/components/ShelfApp";
import { ShelfLoading } from "@/components/mobile/BootScreen";

export const metadata = {
  title: "Una colección de ejemplo",
  description:
    "Treinta discos, cinco racks y la gente que los comparte. Entra, pon uno y mira cómo funciona.",
  robots: { index: false },
};

/**
 * The preview: someone else's shelf, fully playable.
 *
 * Not an empty product waiting to be filled — a collection that already means
 * something, so a visitor can understand what this is before signing up. The
 * content comes from lib/demo.ts and lives only in their browser. Donde hay
 * cuentas, la de ejemplo es /coleccion sin la suya, y proxy.ts manda allí.
 */
export default function DemoPage() {
  // The shelf reads the address, and useSearchParams opts a page out of static
  // rendering unless it sits behind a boundary. Its fallback is only the
  // ground: the opening screen comes from the layout, in front of it.
  return (
    <Suspense fallback={<ShelfLoading />}>
      <ShelfApp />
    </Suspense>
  );
}
