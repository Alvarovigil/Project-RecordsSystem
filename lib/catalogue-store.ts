import type { SupabaseClient } from "@supabase/supabase-js";
import type { Vinyl } from "./types";

/**
 * Guardar en el catálogo compartido un disco recién leído del proveedor.
 *
 * Lo hace el servidor y no el navegador: la ficha es la misma para todo el
 * mundo, así que solo vale lo que se acaba de leer del original.
 *
 * Devuelve la ficha con la dirección que tiene aquí. Si el disco ya estaba (el
 * proveedor le cambió el nombre desde entonces, y con el nombre la dirección),
 * manda la que ya hay: es la que usan las estanterías.
 *
 * Que falle no estropea la importación: la app comprueba si está al guardarlo.
 */
export async function storeRelease(admin: SupabaseClient, userId: string, vinyl: Vinyl): Promise<Vinyl> {
  return (await saveRelease(admin, userId, vinyl)) ?? vinyl;
}

/** Lo mismo, para quien necesita saberlo: `null` si no ha quedado guardado. */
export async function saveRelease(admin: SupabaseClient, userId: string, vinyl: Vinyl): Promise<Vinyl | null> {
  const known = async () => {
    const { data } = await admin
      .from("releases")
      .select("slug")
      .eq("discogs_id", vinyl.discogsId)
      .maybeSingle();
    const slug = (data as { slug: string } | null)?.slug;
    return slug ? { ...vinyl, id: slug } : null;
  };

  const there = await known();
  if (there) return there;
  const { error } = await admin.from("releases").insert(toReleaseRow(vinyl, userId));
  // alguien lo ha metido a la vez: vale el suyo
  return error ? known() : vinyl;
}

export const toReleaseRow = (release: Vinyl, userId: string) => ({
  slug: release.id,
  discogs_id: release.discogsId,
  title: release.title,
  artist: release.artist,
  year: release.year || null,
  genre: release.genre || null,
  label: release.label || null,
  country: release.country || null,
  cover_url: release.cover,
  preview_url: release.previewUrl,
  palette: release.palette,
  tracklist: release.tracklist,
  created_by: userId,
});
