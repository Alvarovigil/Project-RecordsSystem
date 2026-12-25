import type { Metadata } from "next";
import { notFound } from "next/navigation";
import RecordView from "@/components/community/RecordView";
import { loadPublicRecord } from "@/lib/record-public";
import { artistText, recordSentence } from "@/lib/record-text";
import { shareCard } from "@/lib/site";

/**
 * Un disco, por su propia dirección: /disco/<slug>.
 *
 * Hasta ahora un disco era lo único de Rackr sin enlace: la tarjeta para
 * compartir llevaba a la portada de la web. Ahora cada disco tiene una página
 * pública que se puede mandar, que se abre sin cuenta, y que es también la
 * dirección que abrirá la app instalada cuando alguien toque un enlace
 * (docs/app-nativa.md).
 *
 * Se lee del catálogo común (`releases`, lectura pública), por slug: el mismo
 * que usa la tarjeta para compartir. Sin Supabase, del catálogo local.
 */

export const dynamic = "force-dynamic";

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await props.params;
  const r = await loadPublicRecord(slug);
  if (!r) return { title: "Disco" };
  const title = `${r.title} — ${artistText(r.artist)}`;
  const description = recordSentence(r);
  return {
    title,
    description,
    ...shareCard(`/disco/${r.slug}`, title, description),
  };
}

export default async function RecordPage(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params;
  const record = await loadPublicRecord(slug);
  if (!record) notFound();
  return <RecordView record={record} />;
}
