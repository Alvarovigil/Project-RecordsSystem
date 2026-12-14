import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import RecordView, { type PublicRecord } from "@/components/community/RecordView";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { Vinyl } from "@/lib/types";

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

async function loadRecord(raw: string): Promise<PublicRecord | null> {
  let slug = raw;
  try {
    slug = decodeURIComponent(raw);
  } catch {
    /* un % suelto: se busca tal cual */
  }

  const supabase = await getSupabaseServerClient();
  if (supabase) {
    const { data } = await supabase
      .from("releases")
      .select("slug, discogs_id, title, artist, year, genre, label, country, cover_url")
      .eq("slug", slug)
      .maybeSingle();
    if (data)
      return {
        slug: data.slug,
        discogsId: data.discogs_id ?? null,
        title: data.title,
        artist: data.artist,
        year: data.year ?? null,
        genre: data.genre ?? null,
        label: data.label ?? null,
        country: data.country ?? null,
        cover: data.cover_url ?? null,
      };
  }

  try {
    const list: Vinyl[] = JSON.parse(
      await readFile(resolve(process.cwd(), "data/vinilos.json"), "utf8"),
    );
    const v = list.find((x) => x.id === slug);
    if (v)
      return {
        slug: v.id,
        discogsId: v.discogsId ?? null,
        title: v.title,
        artist: v.artist,
        year: v.year ?? null,
        genre: v.genre ?? null,
        label: v.label ?? null,
        country: null,
        cover: v.cover ?? null,
      };
  } catch {
    /* sin catálogo local: no hay disco */
  }
  return null;
}

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await props.params;
  const r = await loadRecord(slug);
  if (!r) return { title: "Disco" };
  const title = `${r.title} — ${r.artist}`;
  const description = [r.year, r.label].filter(Boolean).join(" · ") || "En Rackr Club";
  return {
    title,
    description,
    alternates: { canonical: `/disco/${r.slug}` },
    openGraph: { title, description, images: r.cover ? [{ url: r.cover }] : undefined },
  };
}

export default async function RecordPage(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params;
  const record = await loadRecord(slug);
  if (!record) notFound();
  return <RecordView record={record} />;
}
