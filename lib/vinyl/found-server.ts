import type { SupabaseClient } from "@supabase/supabase-js";
import { DAY_MS, readCatalogueCache, writeCatalogueCache } from "@/lib/catalogue-cache";
import { permittedCover, pullCover } from "@/lib/cover-source";
import { later } from "@/lib/later";
import { soon } from "@/lib/soon";
import type { DiscFacts } from "@/lib/types";
import { drawn, type Disc, type Dressed, type Looked } from "./found";
import { readLabelPhoto } from "./label";
import { pixelsOf } from "./pixels-server";

/**
 * El disco de una edición, mirado una vez y guardado para todos.
 *
 * Solo se guarda lo que sale de aquí: de la ficha del catálogo y de sus fotos,
 * nunca de algo que mande un navegador. Y solo si se han podido mirar todas las
 * fotos que hacían falta: a medias no se guarda.
 *
 * Al cambiar la forma de decidir (found, label o pressing) hay que subir la
 * versión, o se seguirá enseñando lo que decía la anterior.
 */
export type Found = { facts: Omit<DiscFacts, "photos">; photos: DiscFacts["photos"]; disc: Dressed };

export const FOUND = "found:v1:";
/** el color de un disco no cambia, pero la gente corrige su ficha y sube fotos */
export const FOUND_MS = 180 * DAY_MS;
export const foundKey = (id: number | string, album = false) => `${FOUND}${id}${album ? ":album" : ""}`;

export async function readFound(sb: SupabaseClient | null, id: number | string, album = false) {
  const found = await readCatalogueCache<Found>(sb, foundKey(id, album), FOUND_MS);
  return found && { facts: { ...found.facts, photos: found.photos } as DiscFacts, disc: found.disc };
}

/** los que ya están mirados, sin sus fotos, que son casi todo lo que ocupan; `null` si no se ha podido leer */
export async function readFoundMany(sb: SupabaseClient | null, ids: string[]): Promise<Record<string, Disc | null> | null> {
  if (!sb) return null;
  const { data, error } = await sb
    .from("discogs_search_cache")
    .select("query, facts:results->facts, disc:results->disc")
    .in("query", ids.map((id) => foundKey(id)))
    .gte("created_at", new Date(Date.now() - FOUND_MS).toISOString());
  if (error || !data) return null;
  const rows = data as unknown as { query: string; facts: Found["facts"]; disc: Dressed }[];
  return Object.fromEntries(
    rows.map(({ query, facts, disc }) => [query.slice(FOUND.length), disc && { ...disc, facts: { ...facts, photos: [] } }]),
  );
}

/** cada foto pasa por nuestro proxy; aquí se pide a su sitio, que es de donde la saca él */
async function look(thumb: string): Promise<Looked> {
  const target = permittedCover(new URLSearchParams(thumb.split("?")[1] ?? "").get("url"));
  if (!target) return undefined;
  try {
    const r = await pullCover(target.toString(), AbortSignal.timeout(4_000));
    return r ? readLabelPhoto(await pixelsOf(Buffer.from(await r.arrayBuffer()))) : undefined;
  } catch {
    return undefined;
  }
}

/** dos que abren el mismo disco a la vez no lo miran dos veces */
const running = new Map<string, Promise<Dressed | undefined>>();

/** `undefined`: no se ha podido saber, y no se guarda nada */
export function resolveDisc(sb: SupabaseClient | null, id: number | string, album: boolean, facts: DiscFacts) {
  const key = foundKey(id, album);
  let work = running.get(key);
  if (!work) {
    work = (async () => {
      const { disc, missed } = await drawn(facts, look);
      if (missed) return undefined;
      const { photos, ...rest } = facts;
      await writeCatalogueCache(sb, key, { facts: rest, photos, disc } satisfies Found);
      return disc;
    })().finally(() => running.delete(key));
    running.set(key, work);
  }
  return work;
}

/** lo que se hace esperar a quien ha abierto el disco; pasado esto, lo mira su navegador */
const PATIENCE_MS = 1_500;

/** el disco si da tiempo; si no, `undefined`, y se acaba de guardar por detrás */
export async function resolveSoon(sb: SupabaseClient | null, id: number | string, album: boolean, facts: DiscFacts) {
  const work = resolveDisc(sb, id, album, facts).catch(() => undefined);
  later(() => work);
  return soon(work, PATIENCE_MS, undefined);
}
