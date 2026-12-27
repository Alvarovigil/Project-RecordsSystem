import { sameArtist, sameTitle } from "@/lib/find-owned";
import { NextRequest } from "next/server";
import { cleanArtist } from "@/lib/artist";
import { DAY_MS, readCatalogueCache, writeCatalogueCache } from "@/lib/catalogue-cache";
import { catalogueFor, rateLimitedResponse } from "@/lib/discogs-budget";
import { countryLabel } from "@/lib/doors";
import { editionsOf, knownEditions } from "@/lib/editions";
import { getSupabaseAdminClient } from "@/lib/supabase/server";

/**
 * Todas las portadas que existen de un disco.
 *
 * Un disco tiene una portada y a la vez no: la edición española de 1979 lleva
 * otra foto, la reedición de 2015 le cambia el color, y el catálogo elige por
 * su cuenta cuál enseña. Cuando la que sale no es la que tienes en las manos,
 * la ficha está describiendo un objeto que no es el tuyo — y hasta ahora no
 * había manera de arreglarlo.
 *
 * Esto reúne tres fuentes. Las que son una portada van juntas, y las demás
 * fotos de tu edición (la contra, el interior, las galletas), aparte:
 *
 * 1. **Las fotos de esta edición.** Son literalmente este objeto: la portada,
 *    la contraportada, la carpeta abierta. Si la buena está en alguna parte,
 *    está aquí.
 * 2. **Las otras ediciones del mismo álbum**, de donde sale el muestrario para
 *    reconocer la tuya (lib/editions).
 * 3. **La carátula de la tienda de música**, que es la que está limpia y a
 *    buena resolución cuando las escaneadas están torcidas o con brillos.
 *
 * Todas pasan por nuestro proxy: el catálogo no sirve sus imágenes a otro
 * sitio, y una lista de portadas rotas es peor que no ofrecer nada.
 */
const token = () => process.env.DISCOGS_TOKEN;

const proxied = (url: string) => `/api/cover?url=${encodeURIComponent(url)}`;

export type CoverOption = {
  url: string;
  /** la misma, pequeña: para la cuadrícula */
  thumb: string;
  label: string;
  /** otra foto de tu edición, que no es su portada */
  inside?: boolean;
};

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id")?.trim();
  let artist = req.nextUrl.searchParams.get("artist")?.trim().slice(0, 200);
  let album = req.nextUrl.searchParams.get("album")?.trim().slice(0, 200);
  if (id ? !/^\d{1,12}$/.test(id) : !(artist && album))
    return Response.json({ error: "id or artist+album required" }, { status: 400 });

  /* La clave dice con qué se ha buscado. Con id, el nombre sale de la ficha
     del catálogo y nunca de quien llama: lo que se guarda aquí lo ve todo el
     mundo. (v5: las de antes llevaban miniaturas.) */
  const key = id ? `covers:v5:${id}` : `covers:v5:q:${JSON.stringify([artist, album]).toLowerCase()}`;
  const sb = getSupabaseAdminClient();
  const known = await readCatalogueCache<object>(sb, key, 30 * DAY_MS);
  if (known) return Response.json({ ...known, cached: true });

  const catalogue = catalogueFor("covers", req.headers);
  const gate = catalogue.wait();
  if (gate > 0) return rateLimitedResponse(gate, { covers: [] });

  const covers: CoverOption[] = [];
  const add = (c: CoverOption) => {
    if (!covers.some((o) => o.url === c.url)) covers.push(c);
  };

  /* a medias (el catálogo no ha contestado a todo) se enseña, pero no se guarda:
     se quedaría un mes a medias para todos */
  let whole = true;
  const photos: CoverOption[] = [];
  const digital: CoverOption[] = [];
  if (id) {
    const found = token() ? await catalogue.get(`/releases/${id}`) : null;
    const release = found?.kind === "ok" ? (found.data as any) : null;
    if (release) {
      artist = cleanArtist(String(release.artists?.[0]?.name ?? ""));
      album = String(release.title ?? "");
    } else whole = false;
    const images = (release?.images ?? []) as { uri?: string; uri150?: string; type?: string }[];
    const front = Math.max(0, images.findIndex((i) => i.type === "primary"));
    images.forEach(({ uri, uri150 }, n) => {
      if (!uri) return;
      const inside = n !== front;
      const option = { url: proxied(uri), thumb: proxied(uri150 || uri), label: inside ? "" : "Esta edición" };
      if (inside) photos.push({ ...option, inside });
      else add(option);
    });

    const all = (await knownEditions(sb, id)) ?? (release && (await editionsOf(catalogue, sb, id, release)));
    if (all && "editions" in all) {
      for (const e of all.editions)
        if (e.cover && e.id !== Number(id))
          add({
            url: e.cover,
            thumb: e.thumb ?? e.cover,
            label: [e.year, countryLabel(e.country)].filter(Boolean).join(" · ") || "Otra edición",
          });
    } else whole = false;
  }

  /* La tienda de música, sin condiciones: es la más limpia cuando las
     escaneadas están torcidas, y la peor cuando lo que tienes es una prensada
     rara que allí no existe. Quien elige lo ve. */
  if (artist && album) {
    try {
      const q = encodeURIComponent(`${artist} ${album}`);
      const r = await fetch(
        `https://itunes.apple.com/search?term=${q}&entity=album&limit=3`,
        { next: { revalidate: 86400 } },
      );
      if (r.ok) {
        const d = (await r.json()) as {
          results?: { artworkUrl100?: string; artistName?: string; collectionName?: string }[];
        };
        for (const row of d.results ?? []) {
          // versiones de tributo y otros discos del mismo artista: no son este
          if (!sameArtist(row.artistName ?? "", artist) || !sameTitle(row.collectionName ?? "", album)) continue;
          const sized = (px: number) => row.artworkUrl100!.replace(/100x100bb/, `${px}x${px}bb`);
          if (row.artworkUrl100) digital.push({ url: sized(1000), thumb: sized(200), label: "Carátula digital" });
        }
      }
    } catch {
      /* sin carátula de tienda: quedan las del catálogo */
    }
  }

  /* con id: la tuya, la digital y las de las demás; las fotos, al final */
  const fronts = [...covers.slice(0, id ? 1 : 0), ...digital, ...covers.slice(id ? 1 : 0)];
  const payload = { covers: [...fronts.slice(0, 80), ...photos.slice(0, 24)] };
  if (whole && fronts.length > 0) await writeCatalogueCache(sb, key, payload);
  return Response.json(payload);
}
