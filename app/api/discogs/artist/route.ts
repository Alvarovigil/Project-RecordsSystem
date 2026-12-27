import { NextRequest } from "next/server";
import { writeCatalogueCache } from "@/lib/catalogue-cache";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { artistSlug } from "@/lib/artist";
import { artistFacts, type MasterRow } from "@/lib/artist-facts";
import { releaseKind } from "@/lib/artist-kind";
import { bigCovers } from "@/lib/artist-covers";
import { throughOurCover } from "@/lib/cover";
import {
  catalogueFetch,
  catalogueWaitSeconds,
  clientCallWait,
  clientKey,
  clientRequestWait,
  rateLimitedResponse,
  spendClientCalls,
} from "@/lib/discogs-budget";

/**
 * One artist, identified rather than matched.
 *
 * The artist page used to ask the catalogue for the *name* and print whatever
 * came back, which is how somebody looking for Rosalía got a 1970s Spanish
 * singer's ninety-two singles mixed into her discography. They are different
 * people who happen to share a word, and Discogs knows that perfectly well:
 * it has artist ids, and every release names the artist it belongs to by id.
 *
 * So the name is never the key. The order of preference is:
 *
 * 1. **A release you already own.** Its id resolves to exactly one artist —
 *    no guessing, no ranking, no famous-person heuristic. If the shelf has a
 *    record by this artist, this is the path taken and it cannot be wrong.
 * 2. **An artist search**, for somebody whose records you do not have yet. An
 *    exact name match beats a partial one; beyond that it is Discogs's own
 *    relevance, which is the best available signal.
 *
 * Two upstream calls, cached for a month against the artist's id.
 */
const token = () => process.env.DISCOGS_TOKEN;

type Row = {
  id: number;
  title: string;
  year?: number;
  type?: string;
  role?: string;
  format?: string;
  thumb?: string;
  main_release?: number;
  artist?: string;
};

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s*\(\d+\)\s*$/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Quién pregunta, y si alguna consulta se quedó sin hacer por el límite (suyo
 * o de la instancia): una respuesta así no se guarda en la caché.
 */
type Asker = { who: string; limited: boolean };

/**
 * Through the shared budget, like search and barcode: the artist calls spend
 * the same quota, and a 429 here has to make everyone wait, not only this
 * route. A refusal or a wait reads as «nothing», as a failed fetch always did.
 * Each call also counts against the asker's own share of the minute.
 */
async function discogs(path: string, asker: Asker): Promise<any> {
  if (clientCallWait(asker.who) > 0) {
    asker.limited = true;
    return null;
  }
  spendClientCalls(asker.who);
  const r = await catalogueFetch(`https://api.discogs.com${path}`, { revalidate: 3600 });
  if (r.kind === "rate_limited") asker.limited = true;
  return r.kind === "ok" ? r.data : null;
}

/** the id of the artist credited on a record the shelf already holds */
async function artistOfRelease(releaseId: string, asker: Asker) {
  const d = await discogs(`/releases/${encodeURIComponent(releaseId)}`, asker);
  const a = d?.artists?.[0];
  return a?.id ? { id: Number(a.id), name: String(a.name) } : null;
}

async function artistByName(name: string, asker: Asker) {
  const d = await discogs(
    `/database/search?type=artist&per_page=10&q=${encodeURIComponent(name)}`,
    asker,
  );
  const rows: { id: number; title: string; thumb?: string }[] = d?.results ?? [];
  if (rows.length === 0) return null;
  const want = norm(name);
  const exact = rows.find((r) => norm(r.title) === want);
  const pick = exact ?? rows[0];
  return { id: Number(pick.id), name: String(pick.title) };
}

export async function GET(req: NextRequest) {
  if (!token()) return Response.json({ error: "DISCOGS_TOKEN missing" }, { status: 500 });

  const q = req.nextUrl.searchParams.get("q")?.trim();
  const fromRelease = req.nextUrl.searchParams.get("release")?.trim();
  const givenId = req.nextUrl.searchParams.get("id")?.trim();
  const photosFor = req.nextUrl.searchParams.get("photos")?.trim();
  // un número y nada más: acaba dentro de una dirección y de una clave
  if (givenId && !/^\d{1,12}$/.test(givenId))
    return Response.json({ error: "id must be a number" }, { status: 400 });
  if (fromRelease && !/^\d{1,12}$/.test(fromRelease))
    return Response.json({ error: "release must be a number" }, { status: 400 });
  if (!q && !fromRelease && !givenId && !photosFor)
    return Response.json({ error: "q required" }, { status: 400 });

  const asker: Asker = { who: clientKey(req.headers), limited: false };
  /* La petición cuenta para quien pregunta solo cuando va a salir al
     catálogo: lo que contesta la caché no le cuesta nada a nadie. */
  let gated = false;
  const gateWait = () => {
    if (gated) return 0;
    gated = true;
    return clientRequestWait("artist", asker.who);
  };

  /**
   * Cache-only mode, for the search box.
   *
   * A row in a list that updates on every keystroke cannot afford two upstream
   * calls per artist against a budget of sixty a minute for the whole
   * application. With `peek=1` this answers from what has already been looked
   * up and otherwise says nothing — so a portrait appears next to an artist
   * anybody has opened before, and nobody pays for one who has not.
   */
  /**
   * Las caras de todos los artistas de una búsqueda, en una sola llamada.
   *
   * El modo `peek` solo responde por quien ya estuviera resuelto en la caché,
   * y un artista que sale del catálogo — no de tu estantería — no tiene aún
   * ninguna ficha guardada. Resultado: la lista de artistas del buscador salía
   * entera con el disco gris de relleno, que es justo la fila que ese icono
   * está para no ser.
   *
   * Resolver a cada uno cuesta dos llamadas por artista y no cabe en un
   * presupuesto de sesenta por minuto. Pero buscar artistas por nombre es UNA
   * llamada que devuelve cien, con su miniatura — la misma consulta que ya se
   * está haciendo, en la otra pestaña del catálogo. Así que una por búsqueda,
   * guardada un mes contra el texto buscado, y todas las filas tienen cara.
   */
  if (photosFor) {
    const key = `artistpix:${norm(photosFor)}`;
    const sbPix = getSupabaseAdminClient();
    if (sbPix) {
      const { data } = await sbPix
        .from("discogs_search_cache")
        .select("results, created_at")
        .eq("query", key)
        .maybeSingle();
      if (data && Date.now() - new Date(data.created_at).getTime() < 30 * 864e5) {
        return Response.json({ ...data.results, cached: true });
      }
    }

    // Las caras son un adorno: con el minuto gastado no se pide ninguna, y la
    // búsqueda de discos se queda con lo que quede.
    if (catalogueWaitSeconds() > 0 || gateWait() > 0) return Response.json({ artists: [] });
    const found = await discogs(
      `/database/search?type=artist&per_page=25&q=${encodeURIComponent(photosFor)}`,
      asker,
    );
    const artists = ((found?.results ?? []) as { title?: string; thumb?: string }[])
      .map((a) => {
        const name = String(a.title ?? "").replace(/\s*\(\d+\)\s*$/, "");
        // el mismo proxy que las portadas: i.discogs.com no sirve a otro sitio
        const image = a.thumb ? `/api/cover?url=${encodeURIComponent(a.thumb)}` : null;
        return name && image ? { name, slug: artistSlug(name), image } : null;
      })
      .filter(Boolean)
      .slice(0, 25);

    const payload = { artists };
    if (artists.length > 0) await writeCatalogueCache(sbPix, key, payload);
    return Response.json(payload);
  }

  const peek = req.nextUrl.searchParams.get("peek") === "1";
  const sbPeek = peek ? getSupabaseAdminClient() : null;
  if (peek) {
    if (!sbPeek) return Response.json({ artist: null, releases: [] });
    let id = givenId ? Number(givenId) : null;
    if (!id && fromRelease) {
      const { data } = await sbPeek
        .from("discogs_search_cache")
        .select("results")
        .eq("query", `artist:rel:v2:${fromRelease}`)
        .maybeSingle();
      id = (data?.results as { id?: number } | null)?.id ?? null;
    }
    if (!id) return Response.json({ artist: null, releases: [] });
    const { data } = await sbPeek
      .from("discogs_search_cache")
      .select("results")
      // la ficha anterior también vale: aquí solo se busca una cara
      .in("query", [`artist:v9:${id}`, `artist:v7:${id}`, `artist:v6:${id}`])
      .order("query", { ascending: false })
      .limit(1)
      .maybeSingle();
    return Response.json(data?.results ?? { artist: null, releases: [] });
  }

  let ident: { id: number; name: string } | null = null;
  if (givenId) ident = { id: Number(givenId), name: q ?? "" };
  if (!ident) {
    const wait = gateWait();
    if (wait > 0) return rateLimitedResponse(wait, { artist: null, releases: [] });
  }
  if (!ident && fromRelease) ident = await artistOfRelease(fromRelease, asker);
  const byRelease = !givenId && Boolean(ident);
  if (!ident && q) ident = await artistByName(q, asker);
  if (!ident) return Response.json({ artist: null, releases: [] });

  const sb = getSupabaseAdminClient();
  /* La versión en la clave: v2 se filtró con la regla vieja (la que dejaba
     pasar los EP digitales y el vídeo); v3 trae además el tipo de cada disco;
     v4 solo guarda fichas enteras, con el nombre que dice el catálogo;
     v5 trae la portada grande además de la miniatura; v7, lo que se cuenta
     de él (lib/artist-facts); v9, además, sus álbumes y a cuánta gente llega. */
  const key = `artist:v9:${ident.id}`;
  if (sb) {
    const { data } = await sb
      .from("discogs_search_cache")
      .select("results, created_at")
      .eq("query", key)
      .maybeSingle();
    if (data && Date.now() - new Date(data.created_at).getTime() < 30 * 864e5) {
      return Response.json({ ...data.results, cached: true });
    }
  }

  {
    const wait = gateWait();
    if (wait > 0) return rateLimitedResponse(wait, { artist: null, releases: [] });
  }
  /**
   * El formato de los masters, que es de donde sale su tipo.
   *
   * En la discografía de un artista un master no trae formato — y los masters
   * son justo los álbumes —, así que no se podría decir qué es un álbum y qué
   * un sencillo. La búsqueda de masters por artista sí lo trae («Vinyl, LP,
   * Album»), el de su edición principal, y es UNA llamada para todos, en
   * paralelo con las otras dos. Solo se usa para mirar por id: si el nombre
   * arrastra a otro artista homónimo, sus ids no coinciden con ninguno de
   * estos y no estorban.
   */
  const mastersOf = (n: string, order = "") =>
    discogs(
      `/database/search?type=master&per_page=100&artist=${encodeURIComponent(
        n.replace(/\s*\(\d+\)\s*$/, ""),
      )}${order}`,
      asker,
    );
  const [profile, discography, early] = await Promise.all([
    discogs(`/artists/${ident.id}`, asker),
    discogs(`/artists/${ident.id}/releases?sort=year&sort_order=desc&per_page=100`, asker),
    // con un id, el nombre que llega al lado no prueba nada: vale el del perfil
    ident.name && !givenId ? mastersOf(ident.name) : Promise.resolve(null),
  ]);
  // llegado por id y sin nombre: se pregunta ya con el del perfil
  const masters = early ?? ((givenId || !ident.name) && profile?.name ? await mastersOf(String(profile.name)) : null);
  /* Con más de cien, los que han venido no son los conocidos: se piden también
     los que más gente tiene, o «el más coleccionado» de Miles Davis no sería
     Kind Of Blue. Es una llamada más, y solo para discografías así. */
  const known =
    profile?.name && Number(masters?.pagination?.items ?? 0) > 100
      ? await mastersOf(String(profile.name), "&sort=have&sort_order=desc")
      : masters;
  const masterFormat = new Map<number, string[]>();
  /* La discografía solo trae miniaturas de 150 píxeles, y estiradas en la
     ficha se veían a cuadros. La misma búsqueda de masters trae la portada a
     600; para lo que no esté en ella, la oficial, por título (bigCovers). */
  const masterCover = new Map<number, string>();
  for (const m of (masters?.results ?? []) as {
    id?: number;
    format?: string[];
    cover_image?: string;
  }[]) {
    if (m.id && Array.isArray(m.format)) masterFormat.set(Number(m.id), m.format);
    if (m.id && m.cover_image && !m.cover_image.includes("spacer.gif"))
      masterCover.set(Number(m.id), m.cover_image);
  }
  // sin ficha, el nombre es el que mandó quien pregunta: con ese no se busca
  const official = profile?.name ? await bigCovers(String(profile.name)) : () => undefined;

  /**
   * Their records, not everything their name is printed on.
   *
   * `role: "Main"` drops the compilations they appear on once, the remixes
   * they did for other people and the tracks they feature on — all of which
   * are real credits and none of which anybody means by "an artist's records".
   * Masters come before releases where both exist, because a master is the
   * album and a release is one of its forty pressings.
   */
  const rows: Row[] = discography?.releases ?? [];
  const seen = new Set<string>();
  const releases = rows
    .filter((r) => (r.role ?? "Main") === "Main")
    /**
     * Records, not files.
     *
     * La página de un artista actual es sobre todo lanzamientos digitales —
     * «3×File, AAC» — y vídeo, que no son cosas que nadie ponga en una
     * estantería. Se descarta todo lo que nombre un soporte que no es un
     * disco y no nombre además uno que sí; un master no trae formato y se
     * queda, porque un master es el álbum y no una de sus prensadas.
     */
    .filter((r) => {
      const f = String(r.format ?? "");
      if (!f) return true;
      // no word boundary before the noun: Discogs writes "3xFile" and
      // "2xCD", and `\bFile` does not match the first of those
      const digital =
        /(File|CDr|CD|Cassette|DVD|Blu-ray|VHS|Video|Laserdisc|Betamax|Minidisc|SACD|8-Track|All Media)/i.test(
          f,
        );
      /* «EP» no estaba aquí por casualidad y era el agujero: un EP digital
         dice «File, AAC, EP», así que la palabra lo colaba entero. EP es un
         tipo de publicación, no un soporte. */
      const vinyl = /(Vinyl|\bLP\b|7"|10"|12"|Shellac|Flexi|Acetate)/i.test(f);
      return vinyl || !digital;
    })
    // el concierto en Blu-ray es un master como cualquier disco: ese no se queda
    .filter((r) => {
      const f = (r.type === "master" ? masterFormat.get(Number(r.id)) : undefined)?.join(",") ?? "";
      return !/(Blu-ray|DVD|VHS|Laserdisc|Betamax)/i.test(f) || /(Vinyl|LP|CD|File)/i.test(f);
    })
    .filter((r) => {
      const key = norm(String(r.title));
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((r) => ({
      // a master's own id is not a release id; the page needs the one that can
      // actually be imported
      id: r.type === "master" && r.main_release ? Number(r.main_release) : Number(r.id),
      // y su edición principal puede ser la digital: ver lib/on-vinyl
      album: r.type === "master" || undefined,
      title: String(r.title),
      year: r.year,
      format: r.format ? String(r.format).split(",")[0].trim() || undefined : undefined,
      // álbum, sencillo, directo… (lib/artist-kind); null si nada lo dice
      kind: releaseKind(
        r.type === "master" ? masterFormat.get(Number(r.id)) : r.format,
        String(r.title),
      ),
      thumb: throughOurCover(r.thumb),
      cover_image: throughOurCover(
        (r.type === "master" ? masterCover.get(Number(r.id)) : undefined) ??
          official(String(r.title)),
      ),
    }))
    .slice(0, 60);

  /**
   * Through our own origin, like every other Discogs image.
   *
   * `i.discogs.com` refuses to serve to another site, so a raw uri here would
   * be a broken portrait on every artist page. `/api/cover` already exists for
   * exactly this and already caches hard — see its Cache-Control, and the
   * service worker, which keeps these off the network entirely after the first
   * look.
   */
  const raw =
    (profile?.images ?? []).find((i: { type?: string }) => i.type === "primary")?.uri ??
    profile?.images?.[0]?.uri ??
    null;
  const image = raw ? `/api/cover?url=${encodeURIComponent(raw)}` : null;

  const payload = {
    artist: {
      id: ident.id,
      // Discogs disambiguates with a bracketed number; nobody's name has one
      name: String(profile?.name ?? ident.name).replace(/\s*\(\d+\)\s*$/, ""),
      image,
      profile: typeof profile?.profile === "string" ? profile.profile.slice(0, 600) : null,
      url: profile?.uri ?? null,
      facts: profile
        ? artistFacts(
            profile,
            (known?.results ?? []) as MasterRow[],
            Number(masters?.pagination?.items ?? Infinity) <= 100,
          )
        : null,
    },
    releases,
  };

  // the pointer the peek reads: this record belongs to this artist — but only
  // when the record itself said so, not the address or a search by name
  if (byRelease) await writeCatalogueCache(sb, `artist:rel:v2:${fromRelease}`, { id: ident.id });

  // a medias por el límite no se guarda: volvería un mes sin sus discos (ni
  // sin sus tipos, si la búsqueda de masters no contestó). Sin perfil tampoco:
  // el nombre sería el que mandó quien pregunta
  if (!asker.limited && profile && discography && masters && known) await writeCatalogueCache(sb, key, payload);

  return Response.json(payload);
}
