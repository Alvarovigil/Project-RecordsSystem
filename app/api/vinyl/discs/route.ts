import { NextRequest } from "next/server";
import { clientKey, createSlidingLimiter, rateLimitedResponse } from "@/lib/discogs-budget";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { DISCS_AT_ONCE } from "@/lib/vinyl/found";
import { readFoundMany } from "@/lib/vinyl/found-server";

/**
 * Los discos de una estantería, de una vez: solo los que ya están mirados.
 *
 * No pregunta nunca al catálogo ni mira fotos. De cada número dice el disco,
 * `null` si no es un vinilo que se pueda dibujar, o nada si todavía no se sabe:
 * ese se resuelve cuando alguien lo abre (app/api/discogs/specs) o al añadirlo.
 */
const perPerson = createSlidingLimiter(60);
const HOUR = 3600;

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("ids") ?? "";
  // números y nada más, y no más de los que caben
  if (raw.length > DISCS_AT_ONCE * 13 || !/^[1-9]\d{0,11}(,[1-9]\d{0,11})*$/.test(raw))
    return Response.json({ error: "ids required" }, { status: 400 });
  const ids = [...new Set(raw.split(","))];
  if (ids.length > DISCS_AT_ONCE) return Response.json({ error: "too many", most: DISCS_AT_ONCE }, { status: 400 });

  const wait = perPerson.take(clientKey(req.headers));
  if (wait > 0) return rateLimitedResponse(wait);

  const discs = await readFoundMany(getSupabaseAdminClient(), ids);
  if (!discs) return Response.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  /* Un disco no cambia, así que con todos sabidos dura. Si falta alguno puede
     que lo esté mirando alguien ahora: dura un minuto. */
  const complete = ids.every((id) => id in discs);
  const cache = complete
    ? `public, max-age=${24 * HOUR}, s-maxage=${7 * 24 * HOUR}, stale-while-revalidate=${30 * 24 * HOUR}`
    : "public, max-age=60, s-maxage=60";
  return Response.json({ discs }, { headers: { "Cache-Control": cache } });
}
