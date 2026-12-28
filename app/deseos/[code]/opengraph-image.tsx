import { ogCard, OG_SIZE, OG_TYPE } from "@/lib/og/card";
import { ASK, wishWords } from "@/lib/wish-link";
import { loadSharedWishes } from "@/lib/wish-link-server";

export const alt = "Una lista de deseos en Rackr Club";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

/** Una lista de deseos compartida llega con de quién es, cuántos discos y sus portadas. */
export default async function Image(props: { params: Promise<{ code: string }> }) {
  const { code } = await props.params;
  const wishes = await loadSharedWishes(code).catch(() => null);
  if (!wishes) return ogCard({ title: "Lista de deseos", missing: true });
  const { title, description } = wishWords(wishes);
  const card = await ogCard({ title, subtitle: description, foot: ASK, covers: wishes.records.map((r) => r.cover) });
  // cinco minutos y no una hora: al dejar de compartirla, también se va
  if (card.headers.get("Cache-Control")?.includes("3600")) card.headers.set("Cache-Control", "public, max-age=300");
  return card;
}
