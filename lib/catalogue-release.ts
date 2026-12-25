import { writeFile, mkdir, access } from "node:fs/promises";
import { resolve } from "node:path";
import type { Vinyl } from "@/lib/types";
import { downloadDeezerPreview } from "@/lib/preview";
import { DISCOGS_UA } from "@/lib/discogs";

/**
 * De la ficha del catálogo a un disco de Rackr.
 *
 * Lo usan las dos puertas por las que entra un disco: guardarlo suelto
 * (app/api/discogs/release) y traer una colección (app/api/import/step). La
 * misma regla para las dos, y las mismas portadas.
 */
const COVERS_DIR = resolve(process.cwd(), "public/covers");
const PREVIEWS_DIR = resolve(process.cwd(), "public/previews");

function slugify(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

async function fileExists(p: string) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

/**
 * The album on iTunes: a preview, and the cover the label actually published.
 *
 * The artwork is the reason this returns two things now. Discogs images are
 * photographs of somebody's own sleeve — that is the point of the archive, and
 * it is why they are often shot on a kitchen table, at an angle, with the
 * shrink-wrap still on and a window reflected in it. Fine as a record of an
 * object; poor as the thing this app draws at full width on a phone.
 *
 * Apple's is the press artwork: square, straight, high resolution, and the
 * same picture the album has everywhere else. So it is preferred where it can
 * be trusted, and Discogs remains the fallback.
 *
 * **Trusted means matched, not merely returned.** The preview can afford
 * `results[0]` — a wrong thirty seconds is an annoyance. A wrong cover is a
 * different record on your shelf, so the artwork only travels when the album
 * name and the artist both survive normalisation.
 */
async function searchItunesAlbum(
  artist: string,
  album: string,
): Promise<{ preview: string | null; artwork: string | null }> {
  const empty = { preview: null, artwork: null };
  try {
    const term = encodeURIComponent(`${artist} ${album}`);
    // ten rather than three: Apple ranks singles above albums often enough
    // that the record you actually asked for can sit fourth
    const url = `https://itunes.apple.com/search?term=${term}&entity=album&limit=10`;
    const r = await fetch(url);
    if (!r.ok) return empty;
    const data = await r.json();
    const norm = (s: string) =>
      s
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
    const target = norm(album);
    const wantArtist = norm(artist);

    const results = data.results ?? [];
    const loose =
      results.find((c: any) => norm(c.collectionName ?? "").includes(target)) ?? results[0];
    if (!loose?.collectionId) return empty;

    /**
     * The stricter test, for the picture only — and exactness first.
     *
     * "Rumours" comes back alongside "Rumours (Live)" and "Rumours (Super
     * Deluxe Edition)", and a contains-test would take whichever Apple
     * happened to rank first. A deluxe edition's artwork is usually the same
     * picture and sometimes is not, so the plain name wins when there is one.
     */
    const artistOk = (c: any) => {
      const by = norm(c.artistName ?? "");
      return by.includes(wantArtist) || wantArtist.includes(by);
    };
    const strict =
      results.find((c: any) => norm(c.collectionName ?? "") === target && artistOk(c)) ??
      results.find((c: any) => {
        const name = norm(c.collectionName ?? "");
        return (name.includes(target) || target.includes(name)) && artistOk(c);
      });

    /**
     * 100×100 is what the search returns and it is a thumbnail. The size lives
     * in the filename, so asking for a bigger one is a string replacement —
     * undocumented, stable for a decade, and the difference between a cover
     * that survives a phone screen and one that does not.
     */
    const artwork: string | null = strict?.artworkUrl100
      ? String(strict.artworkUrl100).replace(/\/\d+x\d+bb\./, "/1000x1000bb.")
      : null;

    const tracksRes = await fetch(
      `https://itunes.apple.com/lookup?id=${loose.collectionId}&entity=song&limit=5`,
    );
    if (!tracksRes.ok) return { preview: null, artwork };
    const tracksData = await tracksRes.json();
    const songs = (tracksData.results ?? []).filter((r: any) => r.wrapperType === "track");
    return { preview: songs[0]?.previewUrl ?? null, artwork };
  } catch {
    return empty;
  }
}

/** `writeToDisk`: solo en local, donde la portada se guarda al lado del código. */
export async function vinylFromRelease(
  id: number,
  // la ficha tal como llega: su forma la decide el catálogo
  release: any,
  canWriteToDisk: boolean,
): Promise<{ kind: "ok"; vinyl: Vinyl } | { kind: "not-a-record"; format: string }> {
  /**
   * La última puerta: aquí no entra lo que no es un disco.
   *
   * Los filtros de la búsqueda y de la ficha de un artista trabajan con lo
   * que el catálogo cuenta en el listado, que a veces no cuenta nada — y por
   * ese hueco se coló un Blu-ray de un concierto hasta la colección de
   * alguien. Esta ruta sí tiene la ficha completa delante, con sus formatos
   * exactos, así que es el sitio donde la regla se puede aplicar de verdad.
   *
   * Y es el sitio correcto además porque es el único gesto que importa: mirar
   * cualquier cosa está bien, guardarla en una estantería de vinilos no.
   */
  const formats: string[] = (release.formats ?? []).flatMap(
    (f: { name?: string; descriptions?: string[] }) => [f.name, ...(f.descriptions ?? [])],
  );
  const fmt = formats.filter(Boolean).join(" ");
  const isRecord = /(Vinyl|\bLP\b|7"|10"|12"|Shellac|Flexi|Acetate)/i.test(fmt);
  if (fmt && !isRecord) return { kind: "not-a-record", format: formats[0] ?? "otro formato" };

  // build a Vinyl entry — strip Discogs' (N) disambiguators
  const cleanName = (s: string) => s.replace(/\s\(\d+\)/g, "").trim();
  const artist = cleanName(release.artists?.[0]?.name ?? "Unknown");
  const title = cleanName(release.title ?? "Untitled");
  const slug = `${slugify(artist)}-${slugify(title)}-${id}`;

  if (canWriteToDisk) await mkdir(COVERS_DIR, { recursive: true });

  /**
   * The album is looked up before the cover is chosen, because it holds one.
   *
   * It was already being called for the preview; the artwork was sitting in
   * the same response and being thrown away. Asking once and using both is the
   * cheapest improvement available here — no extra request, and the match has
   * already been established by the thing we came for.
   */
  const itunes = await searchItunesAlbum(artist, title);

  let coverPath: string | null = null;
  const discogsImg: string | undefined =
    release.images?.find((i: any) => i.type === "primary")?.uri ?? release.images?.[0]?.uri;
  /**
   * Apple's press artwork wins when there is any.
   *
   * A Discogs image is a photograph of one person's copy — angled, lit by a
   * kitchen window, sometimes still in its shrink-wrap. That is exactly right
   * for an archive of pressings and wrong for the picture this app draws at
   * full width on a phone. Where the two disagree the cost is that a sleeve
   * with genuinely different art — an obi strip, a colour variant, a regional
   * cover — shows the digital release's picture instead. That is the trade,
   * and it is one line to reverse if it ever stops being worth it.
   */
  const imgUrl: string | undefined = itunes.artwork ?? discogsImg;
  if (imgUrl && !canWriteToDisk) {
    /**
     * Both, so the record can never end up without a picture.
     *
     * The proxy tries the first and falls back to the second, so a Discogs
     * image is carried along behind Apple's for the life of the record. If
     * Apple's URL ever stops answering — a catalogue change, a withdrawn
     * album — the sleeve is still drawn instead of leaving a hole.
     */
    const other = itunes.artwork && discogsImg ? `&alt=${encodeURIComponent(discogsImg)}` : "";
    coverPath = `/api/cover?url=${encodeURIComponent(imgUrl)}${other}`;
  } else if (imgUrl) {
    try {
      const imgRes = await fetch(imgUrl, { headers: { "User-Agent": DISCOGS_UA } });
      if (imgRes.ok) {
        const ext = imgUrl.match(/\.(jpe?g|png|webp)(\?|$)/i)?.[1]?.toLowerCase() ?? "jpg";
        const filename = `${slug}.${ext === "jpeg" ? "jpg" : ext}`;
        const dest = resolve(COVERS_DIR, filename);
        const buf = Buffer.from(await imgRes.arrayBuffer());
        await writeFile(dest, buf);
        coverPath = `/covers/${filename}`;
      }
    } catch {}
  }

  // preview: iTunes first, then Deezer (downloaded locally — its URLs expire)
  let previewUrl = itunes.preview;
  if (!previewUrl && canWriteToDisk) {
    await mkdir(PREVIEWS_DIR, { recursive: true });
    const dest = resolve(PREVIEWS_DIR, `${slug}.mp3`);
    if (await downloadDeezerPreview(artist, title, dest)) {
      previewUrl = `/previews/${slug}.mp3`;
    }
  }

  const vinyl: Vinyl = {
    id: slug,
    title,
    artist,
    year: release.year ?? 0,
    genre: (release.genres ?? [])[0] ?? "",
    label: release.labels?.[0]?.name ?? "",
    country: release.country ?? "",
    palette: ["#888", "#666", "#444", "#222", "#000"],
    discogsId: id,
    cover: coverPath,
    previewUrl,
    tracklist: (release.tracklist ?? []).map((t: any) => ({
      position: t.position || "",
      title: t.title || "",
      duration: t.duration || "",
    })),
  };

  return { kind: "ok", vinyl };
}
