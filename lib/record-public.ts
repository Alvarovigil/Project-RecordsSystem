import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { cache } from "react";
import type { PublicRecord } from "@/lib/public-record";
import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "@/lib/supabase/env";
import type { Vinyl } from "@/lib/types";

/**
 * La ficha del catálogo común, que es la misma para todo el mundo: se guarda
 * una hora. Se pregunta sin sesión, así que aquí no puede entrar nada de nadie;
 * lo que no está, o falla, no se guarda (por eso se lanza).
 */
const fromCatalogue = unstable_cache(
  async (slug: string) => {
    const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    const { data, error } = await sb
      .from("releases")
      .select("slug, discogs_id, title, artist, year, genre, label, country, cover_url")
      .eq("slug", slug)
      .maybeSingle();
    if (error || !data) throw new Error("no está");
    return data;
  },
  ["disco-publico"],
  { revalidate: 3600 },
);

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

  if (isSupabaseConfigured) {
    const data = await fromCatalogue(slug).catch(() => null);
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
