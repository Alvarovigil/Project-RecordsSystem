import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { DAY_MS } from "@/lib/catalogue-cache";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

/**
 * Keeps the database awake.
 *
 * On Supabase's free plan a project that goes a week without requests is
 * paused, and it does not wake up by itself: rackr.club stays down until
 * somebody restores it by hand from the dashboard. With a handful of people
 * using it, a quiet week is entirely possible. Vercel calls this once a day
 * (vercel.json) and the smallest real query is enough to count as activity.
 *
 * Anonymous on purpose: it asks for one public id and throws away catalogue
 * answers that had already expired, so there is nothing here worth protecting
 * with a secret.
 */
export async function GET() {
  if (!isSupabaseConfigured) return NextResponse.json({ ok: false, reason: "sin_configurar" });
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { error } = await sb.from("profiles").select("id").limit(1);

  /* De paso, una vez al día, se tira lo que la memoria del catálogo ya no usa:
     pasados treinta días se vuelve a preguntar, y las filas solo ocupan. Menos
     las fichas de artista, que se enseñan aunque sean viejas mientras llega la
     nueva. Que lo llame cualquiera da igual: borra lo caducado y nada más. */
  const purge = await getSupabaseAdminClient()
    ?.from("discogs_search_cache")
    .delete()
    .lt("created_at", new Date(Date.now() - 30 * DAY_MS).toISOString())
    .not("query", "like", "artist:%");
  if (purge?.error) console.error("[keepalive] no se han borrado las búsquedas caducadas:", purge.error.message);

  return NextResponse.json({ ok: !error }, { status: error ? 503 : 200 });
}
