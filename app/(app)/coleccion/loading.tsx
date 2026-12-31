import { ShelfLoading } from "@/components/mobile/BootScreen";

/**
 * While the server answers: the shelf's own dark ground, and nothing else.
 *
 * On a cold start the opening screen is already in front of it, from the
 * route's layout; on a navigation there is no opening screen, and there must
 * not be one.
 */
export default function Loading() {
  return <ShelfLoading />;
}
