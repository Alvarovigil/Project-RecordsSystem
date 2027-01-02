import { OFFICIAL_ID } from "@/lib/official";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { countOf, type Count } from "./reads";

const WEEK = 7 * 864e5;

/**
 * Las cifras del inicio, sin la cuenta de Rackr Club: la sigue todo el mundo
 * desde el primer día, y contarla hincharía justo lo que se quiere saber.
 */
export async function getFigures() {
  const sb = getSupabaseAdminClient();
  const none: Count = { state: "failed" };
  if (!sb) return { people: none, newPeople: none, records: none, newRecords: none, racks: none, follows: none };
  const since = new Date(Date.now() - WEEK).toISOString();

  const people = () => sb.from("profiles").select("id", { count: "exact" }).neq("id", OFFICIAL_ID).limit(1);
  // solo colecciones: un disco metido en un rack está también en la colección (0021)
  const records = () =>
    sb
      .from("list_items")
      .select("list_id, lists!inner(kind, owner_id)", { count: "exact" })
      .eq("lists.kind", "collection")
      .neq("lists.owner_id", OFFICIAL_ID)
      .limit(1);

  const [all, recent, kept, added, racks, follows] = await Promise.all([
    countOf("personas", people()),
    countOf("personas nuevas", people().gte("created_at", since)),
    countOf("discos", records()),
    countOf("discos nuevos", records().gte("added_at", since)),
    countOf(
      "racks",
      sb.from("lists").select("id", { count: "exact" }).eq("kind", "custom").neq("owner_id", OFFICIAL_ID).limit(1),
    ),
    countOf(
      "seguimientos",
      sb
        .from("follows")
        .select("follower_id", { count: "exact" })
        .neq("following_id", OFFICIAL_ID)
        .neq("follower_id", OFFICIAL_ID)
        .limit(1),
    ),
  ]);
  return { people: all, newPeople: recent, records: kept, newRecords: added, racks, follows };
}
