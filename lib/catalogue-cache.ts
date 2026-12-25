import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * La memoria de lo que ya se le ha preguntado al catálogo.
 *
 * Dos reglas que cada ruta escribía por su cuenta y casi todas a medias:
 *
 *  - **La fecha se pone siempre al guardar.** Sin ella, al renovar una fila
 *    caducada se quedaba con la fecha vieja: seguía caducada para siempre, y
 *    cada visita volvía a gastar consultas como si no hubiera memoria.
 *  - **La clave dice de dónde sale la respuesta.** Lo guardado se le enseña a
 *    todo el mundo, así que nunca puede depender de algo que mande quien llama
 *    y que la clave no diga.
 */
const TABLE = "discogs_search_cache";
export const DAY_MS = 864e5;

export async function readCatalogueCache<T>(
  sb: SupabaseClient | null,
  key: string,
  maxAgeMs: number,
): Promise<T | null> {
  if (!sb) return null;
  const { data } = await sb.from(TABLE).select("results, created_at").eq("query", key).maybeSingle();
  if (!data || Date.now() - new Date(data.created_at).getTime() >= maxAgeMs) return null;
  return data.results as T;
}

/** no poder guardar no es un fallo de la respuesta: se preguntará otra vez */
export async function writeCatalogueCache(sb: SupabaseClient | null, key: string, results: unknown) {
  if (!sb) return;
  await sb
    .from(TABLE)
    .upsert({ query: key, results, created_at: new Date().toISOString() }, { onConflict: "query" })
    .then(
      () => {},
      () => {},
    );
}
