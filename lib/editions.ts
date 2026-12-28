import { DAY_MS, readCatalogueCache, writeCatalogueCache } from "@/lib/catalogue-cache";
import { throughOurCover } from "@/lib/cover";
import type { catalogueFor } from "@/lib/discogs-budget";
import { formatWords } from "@/lib/format-words";
import type { Pressing } from "@/lib/types";
import { saysColor } from "@/lib/vinyl/pressing";

/**
 * Las ediciones en vinilo de un disco, con lo que hace falta para reconocer la
 * tuya de un vistazo: su portada, de qué color es, el año y el país.
 *
 * Salen del buscador del catálogo y no de su lista de versiones: cuesta la
 * misma consulta, pero trae el color de cada una y la portada en grande. Solo
 * servidor.
 */
export type Edition = {
  id: number;
  year: string | null;
  country: string | null;
  label: string | null;
  catno: string | null;
  /** «LP · Edición limitada», sin el color, que va en `pressings` */
  format: string | null;
  pressings: Pressing[];
  thumb: string | null;
  cover: string | null;
};
export type Editions = { editions: Edition[]; total: number };

type Format = { name?: string; qty?: string | number; descriptions?: string[]; text?: string };
type Row = {
  id?: number;
  year?: string | number;
  country?: string;
  label?: string[];
  catno?: string;
  formats?: Format[];
  thumb?: string;
  cover_image?: string;
  master_id?: number;
};

/** un álbum famoso tiene quinientas: las primeras trescientas, en tres consultas */
const PAGES = 3;

/** los vinilos de una edición, tal como los apunta el catálogo */
export function pressingsOf(formats: Format[] | null | undefined): Pressing[] {
  return (formats ?? [])
    .filter((f) => /vinyl|shellac|lathe|acetate|flexi/i.test(f.name ?? ""))
    .map((f) => {
      const words = [f.name, ...(f.descriptions ?? [])].join(" ");
      return {
        text: String(f.text ?? ""),
        size: /(^|\s)7"/.test(words) ? 7 : /(^|\s)10"/.test(words) ? 10 : 12,
        picture: /picture disc/i.test(words),
        qty: Math.max(1, Math.trunc(Number(f.qty)) || 1),
      };
    });
}

function formatOf(formats: Format[] | undefined): string | null {
  const parts = (formats ?? []).flatMap((f) => [
    ...(f.descriptions ?? []),
    ...(f.text ?? "").split(",").map((t) => t.trim()).filter((t) => t && !saysColor(t)),
  ]);
  return formatWords(parts.filter((p) => !/^(vinyl|album)$/i.test(p))).join(" · ") || null;
}

const yearOf = (y: unknown) => /^[12]\d{3}/.exec(String(y ?? ""))?.[0] ?? null;
const named = (s: string | undefined) => (s && !/^none$/i.test(s) ? s.replace(/\s\(\d+\)$/, "") : null);
const image = (url: string | undefined) => throughOurCover(url) ?? null;

export const editionsKey = (id: string) => `editions:v3:${id}`;

type Catalogue = ReturnType<typeof catalogueFor>;
type Db = Parameters<typeof readCatalogueCache>[0];

/**
 * Todas, la suya incluida. Lo que no se ha podido mirar no es «no hay más»:
 * entonces devuelve los segundos que hay que esperar, o `null` si ha fallado.
 */
export async function editionsOf(
  catalogue: Catalogue,
  sb: Db,
  id: string,
  release: any,
): Promise<Editions | { retryAfter: number } | null> {
  const own: Edition = {
    id: Number(id),
    year: yearOf(release.released ?? release.year),
    country: release.country || null,
    label: named(release.labels?.[0]?.name),
    catno: named(release.labels?.[0]?.catno),
    format: formatOf(release.formats),
    pressings: pressingsOf(release.formats),
    thumb: image(release.thumb ?? release.images?.[0]?.uri150),
    cover: image(release.images?.[0]?.uri),
  };
  const master = Number(release.master_id);
  if (!master) return { editions: [own], total: 1 };

  const page = (n: number) =>
    catalogue.get(`/database/search?master_id=${master}&type=release&format=Vinyl&per_page=100&page=${n}`, 86400);
  const first = await page(1);
  if (first.kind === "rate_limited") return { retryAfter: first.retryAfter };
  if (first.kind !== "ok") return null;
  const found = first.data as { results?: Row[]; pagination?: { items?: number; pages?: number } };
  const last = Math.min(PAGES, found.pagination?.pages ?? 1);
  const more = await Promise.all(Array.from({ length: last - 1 }, (_, i) => page(i + 2)));
  const rows = [found, ...more.map((m) => (m.kind === "ok" ? (m.data as typeof found) : null))]
    .flatMap((d) => d?.results ?? [])
    // por si el buscador se deja llevar y trae otro disco
    .filter((r) => r.id && (r.master_id === undefined || Number(r.master_id) === master));

  const editions = new Map<number, Edition>([[own.id, own]]);
  for (const r of rows)
    if (!editions.has(Number(r.id)))
      editions.set(Number(r.id), {
        id: Number(r.id),
        year: yearOf(r.year),
        country: r.country && r.country !== "Unknown" ? r.country : null,
        label: named(r.label?.[0]),
        catno: named(r.catno),
        format: formatOf(r.formats),
        pressings: pressingsOf(r.formats),
        thumb: image(r.thumb),
        cover: image(r.cover_image),
      });
  const sorted = [...editions.values()].sort((a, b) => (a.year ?? "9").localeCompare(b.year ?? "9"));
  const all = { editions: sorted, total: Math.max(sorted.length, found.pagination?.items ?? 0) };
  // a medias se enseña, pero no se guarda un mes para todos
  if (more.every((m) => m.kind === "ok")) await writeCatalogueCache(sb, editionsKey(id), all);
  return all;
}

export const knownEditions = (sb: Db, id: string) =>
  readCatalogueCache<Editions>(sb, editionsKey(id), 30 * DAY_MS);
