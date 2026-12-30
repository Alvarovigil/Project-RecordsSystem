import type { SupabaseClient } from "@supabase/supabase-js";
import { vinylFromRelease } from "@/lib/catalogue-release";
import { saveRelease } from "@/lib/catalogue-store";
import type { ImportStatus } from "@/lib/data/types";
import { bulkCallWait, catalogueFetch } from "@/lib/discogs-budget";
import { later } from "@/lib/later";
import type { DiscFacts } from "@/lib/types";
import { discFactsOf } from "@/lib/vinyl/facts";
import { resolveDisc } from "@/lib/vinyl/found-server";
import { getSupabaseAdminClient, getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Un trozo de «traer tu colección».
 *
 * Primero entra de golpe lo que ya está en Rackr; después se leen del catálogo
 * unos pocos de los que faltan, y entran también. Lo pendiente está guardado
 * en la base de datos (0029), así que cada llamada es un paso suelto: si se
 * corta, la siguiente sigue por donde iba.
 *
 * Quién es y qué importación es suya lo comprueba la base de datos con su
 * sesión. La clave del servidor solo se usa para guardar en el catálogo lo que
 * se acaba de leer de él, y para apuntar lo que no se puede traer.
 */
export const maxDuration = 30;
/** se deja de empezar discos nuevos a partir de aquí, para contestar a tiempo */
const SPEND_MS = 12_000;
const PER_STEP = 4;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const say = (message: string, status: number) => Response.json({ message }, { status });
const TRY_AGAIN = "No se ha podido seguir. Lo que ya ha entrado está guardado: inténtalo otra vez.";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const importId = String(body?.importId ?? "");
  if (!UUID.test(importId)) return say("Esa importación ya no está.", 400);

  const sb = await getSupabaseServerClient();
  const { data: auth } = (await sb?.auth.getUser()) ?? { data: null };
  if (!sb || !auth?.user) return say("Para esto necesitas una cuenta.", 401);
  const admin = getSupabaseAdminClient();
  if (!admin || !process.env.DISCOGS_TOKEN) return say("Esto todavía no está disponible.", 503);

  const advance = () => sb.rpc("advance_import", { target: importId });
  const first = await advance();
  if (first.error)
    return first.error.code === "RK012" ? say("Esa importación ya no está.", 404) : say(TRY_AGAIN, 502);
  const status = first.data as ImportStatus & { ready: number };
  // mientras quede algo que solo hay que apuntar, eso va primero y va deprisa
  if (status.state !== "running" || status.ready > 0) return Response.json(status);

  const { stored, retryAfter, broken } = await fetchSome(sb, admin, auth.user.id, importId);
  // la base de datos no deja apuntar: seguir solo gastaría consultas
  if (broken) return say(TRY_AGAIN, 502);
  if (stored === 0) return Response.json({ ...status, retryAfter });
  const last = await advance();
  if (last.error) return say(TRY_AGAIN, 502);
  const now = last.data as ImportStatus;
  return Response.json(now.state === "running" && retryAfter ? { ...now, retryAfter } : now);
}

/**
 * Lee del catálogo unos cuantos de los que faltan. `retryAfter` 0: se puede
 * seguir ya. `broken`: lo que falla es guardar, no leer.
 */
async function fetchSome(sb: SupabaseClient, admin: SupabaseClient, userId: string, importId: string) {
  const claimed = await sb.rpc("claim_import_items", { target: importId, most: PER_STEP });
  if (claimed.error) return { stored: 0, retryAfter: 0, broken: true };
  const ids = ((claimed.data ?? []) as number[]).map(Number);
  // nada que pedir ahora: los tiene otra pestaña, o acaban de fallar y descansan
  if (ids.length === 0) return { stored: 0, retryAfter: 20, broken: false };

  const until = Date.now() + SPEND_MS;
  let stored = 0; // los que han cambiado algo: guardados o descartados
  let retryAfter = 0;
  let broken = false;
  const fresh: { id: number; facts: DiscFacts }[] = [];
  while (ids.length > 0 && Date.now() < until) {
    retryAfter = bulkCallWait();
    if (retryAfter > 0) break;
    const id = ids[0];
    const mark = async (state: "not_vinyl" | "failed") => {
      const { error } = await admin
        .from("import_items")
        .update({ state })
        .eq("import_id", importId)
        .eq("discogs_id", id)
        .eq("state", "pending");
      return !error;
    };

    const r = await catalogueFetch(`https://api.discogs.com/releases/${id}`, { revalidate: 3600 });
    if (r.kind === "rate_limited") {
      retryAfter = r.retryAfter;
      break;
    }
    if (r.kind === "failed" && r.status !== 404) {
      // el catálogo no está bien: este disco ya ha gastado un intento, el resto no
      ids.shift();
      retryAfter = 20;
      break;
    }
    const read = r.kind === "failed" ? null : await vinylFromRelease(id, r.data, !process.env.VERCEL);
    const kept = !read
      ? await mark("failed")
      : read.kind === "ok"
        ? (await saveRelease(admin, userId, read.vinyl)) !== null
        : await mark("not_vinyl");
    // también si no se ha guardado: gasta su intento, o el mismo disco pararía
    // la importación para siempre
    ids.shift();
    if (!kept) {
      broken = true;
      break;
    }
    // con la ficha en la mano, mirar el disco no gasta otra consulta
    if (r.kind === "ok" && read?.kind === "ok") fresh.push({ id, facts: discFactsOf(r.data) });
    stored++;
  }
  // de uno en uno y con la respuesta ya dada: la importación no espera a las fotos
  later(async () => {
    for (const { id, facts } of fresh) await resolveDisc(admin, id, false, facts);
  });
  if (ids.length > 0) await sb.rpc("unclaim_import_items", { target: importId, ids });
  return { stored, retryAfter, broken };
}
