import type { CatalogueFetch } from "@/lib/discogs-budget";

/** ¿esta edición es un disco, y no un archivo, un CD o un vídeo? */
export function isRecord(release: { formats?: { name?: string; descriptions?: string[] }[] }) {
  const words = (release.formats ?? []).flatMap((f) => [f.name, ...(f.descriptions ?? [])]);
  const fmt = words.filter(Boolean).join(" ");
  // sin formato no se puede decir que no
  return !fmt || /(Vinyl|\bLP\b|7"|10"|12"|Shellac|Flexi|Acetate)/i.test(fmt);
}

/**
 * El álbum, en vinilo.
 *
 * La edición «principal» de un álbum actual suele ser la digital: la ficha
 * decía «14 × File, MP3» y guardarlo acababa en «esto no es un vinilo». Quien
 * abre un álbum quiere el disco, así que se busca su primera edición en
 * vinilo. Si no tiene ninguna, se queda la que había y el «no» sigue valiendo.
 */
export async function onVinyl(
  catalogue: { get(path: string, revalidate?: number): Promise<CatalogueFetch> },
  id: number,
  release: any,
): Promise<{ id: number; release: any; failed?: Exclude<CatalogueFetch, { kind: "ok" }> }> {
  const same = { id, release };
  if (isRecord(release) || !release.master_id) return same;
  const v = await catalogue.get(
    `/masters/${Number(release.master_id)}/versions?format=Vinyl&per_page=5&sort=released&sort_order=asc`,
    86400,
  );
  // no poder mirar no es «no existe»: quien llama lo dice, y no lo guarda
  if (v.kind !== "ok") return { ...same, failed: v };
  const first = Number((v.data as any)?.versions?.[0]?.id);
  if (!first) return same;
  const r = await catalogue.get(`/releases/${first}`, 86400);
  return r.kind === "ok" ? { id: first, release: r.data } : { ...same, failed: r };
}
