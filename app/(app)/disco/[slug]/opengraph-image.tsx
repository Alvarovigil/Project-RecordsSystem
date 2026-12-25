import { ogCard, OG_SIZE, OG_TYPE } from "@/lib/og/card";
import { loadPublicRecord } from "@/lib/record-public";
import { artistText, labelText } from "@/lib/record-text";

export const alt = "Un disco en Rackr Club";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

/** A shared record arrives with its sleeve, its title and who made it. */
export default async function Image(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params;
  const r = await loadPublicRecord(slug);
  if (!r) return ogCard({ title: "Un disco en Rackr Club", missing: true });
  return ogCard({
    title: r.title,
    subtitle: artistText(r.artist),
    foot: [r.year || null, labelText(r.label)].filter(Boolean).join(" · "),
    covers: [r.cover],
  });
}
