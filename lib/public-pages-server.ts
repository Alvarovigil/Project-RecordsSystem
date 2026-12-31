import { cache } from "react";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Lo que las páginas públicas preguntan por su dirección.
 *
 * El título y la página hacen la misma pregunta: con `cache`, en una visita se
 * hace una vez.
 */
export const profileByHandle = cache(async (username: string) => {
  const supabase = await getSupabaseServerClient();
  const { data } = (await supabase
    ?.from("profiles")
    .select("id, username, display_name, avatar_url, verified")
    // la pestaña Perfil enlaza por id hasta que sabe tu nombre
    .eq(/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(username) ? "id" : "username", username)
    .maybeSingle()) ?? { data: null };
  return data;
});

/** El rack de esa persona con ese nombre en la dirección. */
export const rackBySlug = cache(async (ownerId: string, handle: string, slug: string) => {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("lists")
    .select("id, title, kind, description, item_count")
    .eq("owner_id", ownerId)
    .eq("slug", slug)
    .maybeSingle();
  return data ?? rackByLink(supabase, handle, slug);
});

/**
 * El rack de esta dirección, para quien no lo encuentra en ninguna lista.
 *
 * Uno «solo con el enlace» no se puede listar, pero su dirección lo abre
 * (0026). Mientras esa función no exista, contesta nulo y manda la consulta de
 * siempre.
 */
async function rackByLink(
  supabase: NonNullable<Awaited<ReturnType<typeof getSupabaseServerClient>>>,
  handle: string,
  slug: string,
) {
  const { data } = await supabase
    .rpc("rack_by_link", { handle, rack_slug: slug })
    .select("id, title, kind, description, item_count")
    .maybeSingle();
  return data;
}
