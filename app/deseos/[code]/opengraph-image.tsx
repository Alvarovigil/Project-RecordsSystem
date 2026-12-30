import { ogCard, OG_SIZE, OG_TYPE } from "@/lib/og/card";
import { wishesCard } from "@/lib/og/wishes";
import { loadSharedWishes } from "@/lib/wish-link-server";

export const alt = "Una lista de deseos en Rackr Club";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

/** Una lista de deseos compartida llega con su tarjeta: de quién es, cuántos discos y sus portadas. */
export default async function Image(props: { params: Promise<{ code: string }> }) {
  const { code } = await props.params;
  const wishes = await loadSharedWishes(code).catch(() => null);
  return wishes ? wishesCard(wishes) : ogCard({ title: "Lista de deseos", missing: true });
}
