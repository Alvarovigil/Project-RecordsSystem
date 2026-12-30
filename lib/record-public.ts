import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { cache } from "react";
import type { PublicRecord } from "@/components/community/RecordView";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { Vinyl } from "@/lib/types";

/**
 * Un disco por su slug, para su página y para la tarjeta de su enlace.
 *
 * Se lee del catálogo común (`releases`, lectura pública). Sin Supabase, o si
 * no está allí, del catálogo local. En una misma visita se pregunta una vez.
 */
export const loadPublicRecord = cache(async (raw: string): Promise<PublicRecord | null> => {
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
});
