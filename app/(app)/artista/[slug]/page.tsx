import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ArtistView from "@/components/community/ArtistView";
import { resolveArtist } from "@/lib/artist-known-server";
import { titleFromSlug } from "@/lib/artist-known";

/** el slug como se escribió; un % suelto se pregunta tal cual */
function plain(slug: string) {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
}

export async function generateMetadata(props: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const params = await props.params;
  const slug = plain(params.slug);
  const name = (await resolveArtist(slug)).name ?? titleFromSlug(slug);
  return {
    title: name,
    description: `Los discos de ${name} en vinilo, en Rackr Club.`,
    alternates: { canonical: `/artista/${params.slug.toLowerCase()}` },
  };
}

/**
 * An artist's page.
 *
 * Derived rather than stored — there is no artist table; see lib/artist. The
 * slug is the only thing in the URL, and the page resolves it against your own
 * library on the client, which is where the library lives.
 *
 * Antes de eso, una sola pregunta en el servidor: ¿hay alguien con este
 * nombre? Si ni el catálogo ni la base lo conocen, 404 — una dirección
 * inventada ya no fabrica un artista. Ante un límite o una duda, la página
 * sale como siempre (lib/artist-known-server).
 */
export default async function ArtistPage(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const { verdict, name } = await resolveArtist(plain(params.slug));
  if (verdict === "unknown") notFound();
  return <ArtistView slug={params.slug} knownName={name} />;
}
