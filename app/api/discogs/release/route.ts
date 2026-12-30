import { NextRequest } from "next/server";
import { writeFile, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Vinyl } from "@/lib/types";
import { vinylFromRelease } from "@/lib/catalogue-release";
import { onVinyl } from "@/lib/on-vinyl";
import { storeRelease } from "@/lib/catalogue-store";
import { later } from "@/lib/later";
import { discFactsOf } from "@/lib/vinyl/facts";
import { resolveDisc } from "@/lib/vinyl/found-server";
import { getSupabaseAdminClient, getSupabaseServerClient } from "@/lib/supabase/server";
import { catalogueFor, rateLimitedResponse, type CatalogueFetch } from "@/lib/discogs-budget";

/**
 * Read at request time, never at module scope.
 *
 * `const TOKEN = process.env.DISCOGS_TOKEN` runs once, when the module is first
 * loaded — and whatever it saw then is what this route believes forever. On
 * Vercel that captured an undefined, and every Discogs call in production
 * failed with "DISCOGS_TOKEN missing": no search, no barcode, no way to add a
 * record at all. A function call costs nothing and cannot go stale.
 */
const token = () => process.env.DISCOGS_TOKEN;

const DATA_PATH = resolve(process.cwd(), "data/vinilos.json");

/**
 * Con sesión, el disco queda en el catálogo compartido desde aquí. Sin ella
 * (o sin la clave del servidor) la ficha se devuelve igual y no se guarda.
 */
async function stored(vinyl: Vinyl): Promise<Vinyl> {
  try {
    const admin = getSupabaseAdminClient();
    const auth = admin && (await (await getSupabaseServerClient())?.auth.getUser());
    return admin && auth?.data.user ? await storeRelease(admin, auth.data.user.id, vinyl) : vinyl;
  } catch {
    return vinyl;
  }
}

export async function POST(req: NextRequest) {
  if (!token()) {
    return Response.json({ error: "DISCOGS_TOKEN missing" }, { status: 500 });
  }
  const body = await req.json().catch(() => null);
  const releaseId = Number(body?.releaseId);
  const isMaster = Boolean(body?.isMaster);
  // un número y nada más: esto acaba dentro de una dirección
  if (!Number.isSafeInteger(releaseId) || releaseId <= 0)
    return Response.json({ error: "releaseId required" }, { status: 400 });

  const catalogue = catalogueFor("release", req.headers);
  const refused = (r: Exclude<CatalogueFetch, { kind: "ok" }>) =>
    r.kind === "rate_limited"
      ? rateLimitedResponse(r.retryAfter)
      : Response.json({ error: "catalogue", status: r.status ?? null }, { status: r.status ?? 502 });

  /**
   * A master id is not a release id, and Discogs will happily serve you a
   * different record under the same number.
   *
   * The search deliberately returns masters — they are the canonical entry for
   * an album, above its forty pressings — and flags them with `isMaster`. This
   * route used to ignore the flag and ask /releases/{id} regardless, so asking
   * for the master of "Rumours Live" returned Ferrante & Teicher's "Midnight
   * Cowboy": a valid record, a plausible-looking import, and the wrong one.
   * Silent, because nothing in the chain had any way to notice.
   *
   * A master resolves to its `main_release`, which is the pressing Discogs
   * considers definitive — and the one someone searching by album name meant.
   */
  let id = releaseId;
  if (isMaster) {
    const m = await catalogue.get(`/masters/${releaseId}`);
    if (m.kind !== "ok") return refused(m);
    id = Number((m.data as { main_release?: number }).main_release ?? releaseId);
  }

  const r = await catalogue.get(`/releases/${id}`);
  if (r.kind !== "ok") return refused(r);

  // Vercel's filesystem is read-only: there we serve the artwork through our
  // own image proxy instead of keeping a copy on disk.
  const canWriteToDisk = !process.env.VERCEL;
  // pidió el álbum y su edición principal no es un disco: la suya en vinilo
  const pick = isMaster || body?.album ? await onVinyl(catalogue, id, r.data) : { id, release: r.data, failed: undefined };
  if (pick.failed) return refused(pick.failed);
  const read = await vinylFromRelease(pick.id, pick.release, canWriteToDisk);
  if (read.kind === "not-a-record") {
    return Response.json(
      {
        error: "not-a-record",
        // lo que se le enseña a quien lo intenta, en sus palabras
        message: `Esto no es un vinilo: es ${read.format}.`,
      },
      { status: 422 },
    );
  }
  const { vinyl } = read;

  // The local catalogue file is a development convenience; with a session the
  // record is stored in the shared catalogue, below.
  if (canWriteToDisk) try {
    const raw = await readFile(DATA_PATH, "utf8");
    const list: Vinyl[] = JSON.parse(raw);
    if (!list.some((v) => v.id === vinyl.id)) {
      list.push(vinyl);
      await writeFile(DATA_PATH, JSON.stringify(list, null, 2) + "\n");
    }
  } catch {}

  /* Se va a abrir enseguida, y con la ficha en la mano mirar el disco no gasta
     otra consulta. Después de contestar: guardar no espera a las fotos. */
  const admin = getSupabaseAdminClient();
  if (admin) later(() => resolveDisc(admin, pick.id, false, discFactsOf(pick.release)));

  return Response.json({ vinyl: await stored(vinyl) });
}
