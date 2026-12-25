import { rowsThroughOurCover } from "@/lib/cover";
import { NextRequest } from "next/server";
import {
  catalogueFetch,
  clientCallWait,
  clientKey,
  clientRequestWait,
  rateLimitedResponse,
  spendClientCalls,
} from "@/lib/discogs-budget";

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


type DiscogsResult = {
  id: number;
  title: string;
  year?: number;
  country?: string;
  label?: string | string[];
  genre?: string | string[];
  cover_image?: string;
  thumb?: string;
  format?: string[];
  community?: { want?: number; have?: number };
};

/**
 * Una forma del código, preguntada al catálogo.
 *
 * Antes un 429 devolvía una lista vacía, y la tarjeta del escáner decía «no lo
 * encontramos» de un disco que sí estaba: el límite se disfrazaba de catálogo
 * incompleto. Ahora el límite vuelve como lo que es.
 */
type Lookup =
  | { kind: "ok"; rows: DiscogsResult[] }
  | { kind: "rate_limited"; retryAfter: number }
  | { kind: "failed" };

async function byBarcode(code: string, signal?: AbortSignal): Promise<Lookup> {
  const url = new URL("https://api.discogs.com/database/search");
  url.searchParams.set("barcode", code);
  url.searchParams.set("type", "release");
  url.searchParams.set("per_page", "50");
  const r = await catalogueFetch(url, { signal, revalidate: 3600 });
  if (r.kind === "rate_limited") return r;
  if (r.kind === "failed") return { kind: "failed" };
  return { kind: "ok", rows: ((r.data as { results?: DiscogsResult[] })?.results ?? []) };
}

/**
 * The same physical sleeve can be printed as EAN-13, UPC-A (12 digits) or with
 * the barcode spaced out on Discogs. Scanners hand us the bare digits, so we
 * ask for every shape the number could have been catalogued under.
 */
function variants(raw: string) {
  const digits = raw.replace(/\D/g, "");
  const out = new Set<string>([raw, digits]);
  if (digits.length === 13 && digits.startsWith("0")) out.add(digits.slice(1));
  if (digits.length === 12) out.add(`0${digits}`);
  return Array.from(out).filter(Boolean);
}

export async function GET(req: NextRequest) {
  if (!token()) {
    return Response.json({ error: "DISCOGS_TOKEN missing" }, { status: 500 });
  }
  const code = req.nextUrl.searchParams.get("code")?.trim();
  if (!code) return Response.json({ error: "code required" }, { status: 400 });

  // cada escaneo pregunta al catálogo: cuenta para quien escanea (lib/discogs-budget)
  const who = clientKey(req.headers);
  const gateWait = clientRequestWait("barcode", who);
  if (gateWait > 0) return rateLimitedResponse(gateWait, { code });

  /**
   * Las formas del código, de una en una y parando en cuanto una acierta.
   *
   * Casi siempre la primera — los dígitos tal cual — es la buena, y lanzar las
   * tres a la vez gastaba tres consultas del minuto por cada disco escaneado.
   */
  const found: DiscogsResult[] = [];
  let limited: number | null = null;
  let anyAnswered = false;
  for (const v of variants(code)) {
    if (req.signal.aborted) return new Response(null, { status: 499 });
    const mine = clientCallWait(who);
    if (mine > 0) {
      limited = mine;
      break;
    }
    spendClientCalls(who);
    const r = await byBarcode(v, req.signal);
    if (r.kind === "rate_limited") {
      limited = r.retryAfter;
      break;
    }
    if (r.kind === "failed") continue;
    anyAnswered = true;
    found.push(...r.rows);
    if (r.rows.length > 0) break;
  }
  // Sin una sola fila y con el límite de por medio, no se sabe si está: se dice
  // que hay que esperar, nunca «no encontrado».
  if (found.length === 0 && limited !== null) return rateLimitedResponse(limited, { code });
  if (found.length === 0 && !anyAnswered)
    return Response.json({ error: "unavailable", code }, { status: 503 });
  const byId = new Map(found.map((r) => [r.id, r]));

  const isVinyl = (r: DiscogsResult) =>
    (r.format ?? []).some((f) => /vinyl|lp|7"|10"|12"/i.test(f));

  // A barcode identifies one pressing, but Discogs often lists the box set, the
  // reissue and the CD under the same number. Vinyl first, then the pressing
  // most people own — that is almost always the one in your hands.
  const ranked = Array.from(byId.values()).sort((a, b) => {
    const fmt = Number(isVinyl(b)) - Number(isVinyl(a));
    if (fmt !== 0) return fmt;
    return (b.community?.have ?? 0) - (a.community?.have ?? 0);
  });

  const cleanTitle = (s: string) => s.replace(/\s\(\d+\)/g, "");
  const results = rowsThroughOurCover(ranked.slice(0, 8).map((r) => ({
    id: r.id,
    title: cleanTitle(r.title ?? ""),
    year: r.year,
    country: r.country,
    label: Array.isArray(r.label) ? r.label[0] : r.label,
    genre: Array.isArray(r.genre) ? r.genre[0] : r.genre,
    cover_image: r.cover_image,
    thumb: r.thumb,
    format: r.format,
  })));

  return Response.json({ code, results, match: results[0] ?? null });
}
