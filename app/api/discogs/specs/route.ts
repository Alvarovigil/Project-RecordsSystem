import { NextRequest } from "next/server";
import { DAY_MS, readCatalogueCache, writeCatalogueCache } from "@/lib/catalogue-cache";
import { throughOurCover } from "@/lib/cover";
import { discogsToken } from "@/lib/discogs";
import { catalogueFor, rateLimitedResponse } from "@/lib/discogs-budget";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { tracksOf } from "@/lib/tracklist";
import { onVinyl } from "@/lib/on-vinyl";
import type { DiscFacts, RecordSpecs } from "@/lib/types";

/**
 * The technical sheet of one pressing.
 *
 * Everything here exists in Discogs already and almost none of it is in our
 * catalogue: we keep the eight fields the shelf needs to draw a record, not
 * the forty a collector uses to tell two copies of the same album apart.
 * Copying all of them into `releases` would mean a migration, a backfill for
 * every record already imported, and a second copy of somebody else's database
 * going stale in ours. Asking on demand costs one request the first time
 * somebody opens the card, and nothing after that.
 *
 * Cached for a day, shared by everybody, which is the part that matters: Discogs
 * allows sixty calls a minute for the whole application, and a pressing's
 * catalogue number does not change. Only the market figures do, and being a
 * few hours stale about how many people own a record is not a problem anyone
 * has.
 */

/** Drop Discogs' "(2)" disambiguators — they are database bookkeeping. */
const clean = (s: string) => s.replace(/\s\(\d+\)/g, "").trim();

/**
 * The credits worth printing.
 *
 * A release can carry a hundred `extraartists`, most of them the second
 * assistant engineer. These are the roles that change what the object *is* or
 * how it sounds — who cut the lacquer is a genuine argument between two
 * pressings — and they are the ones shops put on the shelf talker.
 */
const ROLES = [
  { match: /lacquer cut|mastered|remaster/i, label: "Masterizado" },
  { match: /produce/i, label: "Producción" },
  { match: /mixed/i, label: "Mezcla" },
  { match: /recorded|engineer/i, label: "Grabación" },
  { match: /artwork|design|illustration|photography|sleeve/i, label: "Diseño" },
];

/**
 * The notes, minus the small print.
 *
 * Discogs' notes field is where the useful sentence — recorded at Criteria,
 * gatefold with a printed inner sleeve, some copies include a poster — sits
 * buried in copyright lines, publisher addresses and label boilerplate that
 * are on the sleeve because a lawyer required them, not because anyone reads
 * them. Dropping those lines is the difference between a paragraph worth
 * opening the card for and eight lines of a Warner address in Los Angeles.
 */
/**
 * Discogs writes its notes in its own markup: `[a1876358]` for an artist,
 * `[l123]` for a label, `[url=…]` around links. It renders on their site and
 * arrives here as raw ids in the middle of a sentence — "extra special thanks
 * to [a1876358]" — which looks like our bug, not theirs.
 */
const REF = "\u0000";

const demarkup = (s: string) =>
  s
    .replace(/\[url=[^\]]*\]|\[\/url\]/gi, "")
    // an artist reference we cannot resolve to a name carries no information
    // — the line it is in gets dropped below rather than printed with a hole
    .replace(/\[[almr]=?\d+\]/gi, REF)
    .replace(/\[[^\]]{0,40}\]/g, "")
    .replace(/[ \t]{2,}/g, " ");

function notes(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const kept = demarkup(raw)
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .filter((l) => !l.includes(REF))
    .filter((l) => !/^[℗©(]|^A Division of|Music Corp|\(ASCAP\)|\(BMI\)|All rights reserved/i.test(l))
    .slice(0, 4);
  const text = kept.join("\n");
  if (!text) return null;
  // cut on a line, never mid-word: a paragraph that ends in "Ga…" reads as a
  // bug rather than as an abbreviation
  return text.length > 320 ? `${kept.slice(0, 2).join("\n")}…` : text;
}

/**
 * De qué está hecho el disco: la nota de cada vinilo, donde se dice su color, y
 * las fotos que podrían ser su galleta. El catálogo no dice cuál es cuál, así
 * que van todas las cuadradas y la reconoce el navegador (lib/vinyl/label).
 */
function discOf(release: any): DiscFacts {
  const vinyl = (release.formats ?? []).filter((f: any) => /vinyl|shellac|lathe|acetate|flexi/i.test(f.name ?? ""));
  const pressings = vinyl.map((f: any) => {
    const words = [f.name, ...(f.descriptions ?? [])].join(" ");
    return {
      text: String(f.text ?? ""),
      size: /(^|\s)7"/.test(words) ? 7 : /(^|\s)10"/.test(words) ? 10 : 12,
      picture: /picture disc/i.test(words),
    };
  });
  const square = (release.images ?? []).map((i: any, n: number) => ({ ...i, n })).filter((i: any) => {
    const shape = (i.width ?? 0) / (i.height || 1);
    return typeof i.uri === "string" && shape > 0.85 && shape < 1.18;
  });
  // la portada, la última: casi nunca es la galleta, pero en un maxi sin funda sí
  const last = (i: any) => (i.type === "primary" ? 1 : 0);
  const photos = square
    .sort((a: any, b: any) => last(a) - last(b))
    .slice(0, 24)
    .map((i: any) => ({
      thumb: `/api/cover?url=${encodeURIComponent(i.uri150 || i.uri)}`,
      full: `/api/cover?url=${encodeURIComponent(i.uri)}`,
      n: i.n,
    }));
  const label = release.labels?.[0];
  return {
    pressings,
    photos: pressings.length ? photos : [],
    label: label?.name ? clean(label.name) : null,
    catno: label?.catno && !/^none$/i.test(label.catno) ? label.catno : null,
    year: /^\d{4}/.exec(release.released ?? "")?.[0] ?? null,
    tracks: pressings.length ? tracksOf(release) : [],
  };
}

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id")?.trim();
  // un número y nada más: esto acaba dentro de una dirección
  if (!id || !/^\d{1,12}$/.test(id)) return Response.json({ error: "id required" }, { status: 400 });

  const album = req.nextUrl.searchParams.get("album") === "1";
  const key = `specs:v5:${id}${album ? ":album" : ""}`;
  const sb = getSupabaseAdminClient();

  /* Solo el disco, para dibujarlo asomando de la funda. Se pide cada vez que se
     abre un disco, y el color de un vinilo no cambia nunca: dura noventa días
     guardado para no gastar una consulta del catálogo por mirar. */
  const onlyDisc = req.nextUrl.searchParams.get("disc") === "1";
  const discKey = `disc:v2:${id}${album ? ":album" : ""}`;
  if (onlyDisc) {
    const disc = await readCatalogueCache<DiscFacts>(sb, discKey, 90 * DAY_MS);
    if (disc) return Response.json({ disc, cached: true });
  }

  const known = await readCatalogueCache<RecordSpecs>(sb, key, DAY_MS);
  if (known) return Response.json(onlyDisc ? { disc: known.disc } : { specs: known, cached: true });

  if (!discogsToken()) return Response.json({ error: "sin-token" }, { status: 503 });

  const catalogue = catalogueFor(onlyDisc ? "disc" : "specs", req.headers);
  const found = await catalogue.get(`/releases/${id}`, 86400);
  // 429 travels as itself, so the card can say it is a rate limit rather
  // than inventing a generic failure
  if (found.kind === "rate_limited") return rateLimitedResponse(found.retryAfter);
  if (found.kind !== "ok")
    return Response.json({ error: "catalogue" }, { status: found.status ?? 502 });
  const pick = album ? await onVinyl(catalogue, Number(id), found.data) : null;
  if (pick?.failed)
    return pick.failed.kind === "rate_limited"
      ? rateLimitedResponse(pick.failed.retryAfter)
      : Response.json({ error: "catalogue" }, { status: pick.failed.status ?? 502 });
  const release = (pick?.release ?? found.data) as any;

  const identifier = (type: RegExp) =>
    (release.identifiers ?? []).find((i: any) => type.test(i.type ?? ""));

  const label = release.labels?.[0];

  /**
   * The format line, written the way a shop writes it.
   *
   * Discogs splits it into a name, a quantity, a free-text note and a list of
   * descriptions — "Vinyl", "2", "180 g", ["LP", "Album", "Reissue"] — and
   * every record store in the world prints that back as one line. Rebuilding
   * it here rather than in the component keeps the card free of somebody
   * else's data shape.
   */
  const formats: string[] = (release.formats ?? []).map((f: any) => {
    const qty = Number(f.qty) > 1 ? `${f.qty}× ` : "";
    const parts = [...(f.descriptions ?? []), f.text].filter(Boolean);
    return `${qty}${f.name}${parts.length ? `, ${parts.join(", ")}` : ""}`;
  });

  /**
   * The photographs of this copy, which is the part a screen can actually
   * show. A release page on Discogs carries the back, the gatefold, the inner
   * sleeves and a scan of each label — the things you turn a record over to
   * look at. The front is left out: it is already three hundred pixels tall at
   * the top of the sheet.
   */
  const images = (release.images ?? [])
    .filter((i: any) => i.type !== "primary" && typeof i.uri === "string")
    .slice(0, 8)
    .map((i: any) => ({
      thumb: `/api/cover?url=${encodeURIComponent(i.uri150 || i.uri)}`,
      full: `/api/cover?url=${encodeURIComponent(i.uri)}`,
      wide: (i.width ?? 0) > (i.height ?? 0) * 1.4,
    }));

  // la de delante, a su tamaño: para quien llega con una miniatura
  const front =
    (release.images ?? []).find((i: any) => i.type === "primary")?.uri ?? release.images?.[0]?.uri;

  const credits = ROLES.map(({ match, label: role }) => {
    const names = (release.extraartists ?? [])
      .filter((a: any) => match.test(a.role ?? ""))
      .map((a: any) => clean(a.name ?? ""))
      .filter(Boolean);
    // the same person credited twice under two spellings of one role is
    // noise, not information
    return { role, names: Array.from(new Set(names)).slice(0, 3) as string[] };
  }).filter((c) => c.names.length > 0);

  /**
   * The same credits again, but by person rather than by job.
   *
   * Kevin Parker wrote it, played it, produced it and mixed it — printed by
   * role that is his name four times down the card, which reads as a database
   * dump. Printed by person it reads the way a sleeve does, and it is the one
   * fact about Currents worth noticing.
   */
  const people: { name: string; roles: string[] }[] = [];
  for (const { role, names } of credits) {
    for (const name of names) {
      const found = people.find((p) => p.name === name);
      if (found) found.roles.push(role);
      else people.push({ name, roles: [role] });
    }
  }
  // most credited first: the person who made most of the record leads
  people.sort((a, b) => b.roles.length - a.roles.length);

  const specs: RecordSpecs = {
    label: label?.name ? clean(label.name) : null,
    catno: label?.catno || null,
    formats,
    disc: discOf(release),
    country: release.country ?? null,
    released: release.released_formatted || release.released || null,
    genres: release.genres ?? [],
    styles: release.styles ?? [],
    pressedBy:
      (release.companies ?? [])
        .filter((c: any) => /pressed by|manufactured by/i.test(c.entity_type_name ?? ""))
        .map((c: any) => clean(c.name))[0] ?? null,
    barcode: identifier(/barcode/i)?.value ?? null,
    matrix: identifier(/matrix/i)?.value ?? null,
    credits,
    images,
    cover: throughOurCover(front) ?? null,
    people: people.slice(0, 8),
    notes: notes(release.notes),
    tracklist: tracksOf(release),
    have: release.community?.have ?? null,
    want: release.community?.want ?? null,
    rating: release.community?.rating?.average ?? null,
    ratingCount: release.community?.rating?.count ?? null,
    lowestPrice: typeof release.lowest_price === "number" ? release.lowest_price : null,
    forSale: release.num_for_sale ?? null,
    url: release.uri ?? `https://www.discogs.com/release/${id}`,
  };

  await Promise.all([
    writeCatalogueCache(sb, key, specs),
    writeCatalogueCache(sb, discKey, specs.disc),
  ]);
  return Response.json(onlyDisc ? { disc: specs.disc } : { specs });
}
