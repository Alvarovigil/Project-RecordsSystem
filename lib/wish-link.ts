import { throughOurCover } from "@/lib/cover";

/** El enlace de una lista de deseos y lo que se ve al abrirlo (0035, 0036). */

/** para enseñarlo o copiarlo, con `publicUrl` (lib/platform) */
export const wishPath = (code: string) => `/deseos/${code}`;
export const isWishCode = (code: string) => /^[A-Za-z0-9]{16}$/.test(code);

/** en desarrollo se abren sin base de datos: esta, con discos; y `NO_WISHES`, vacía */
export const SAMPLE_WISHES = "DeseosDeEjemplo1";
export const NO_WISHES = "DeseosDeEjemplo0";

export type SharedRecord = {
  /** el `id` de un Vinyl, para guardarlo; null si la base todavía no lo da (0036), como los otros tres */
  slug: string | null;
  /** para su ficha y sus canciones */
  discogsId: number | null;
  genre: string | null;
  /** el fragmento, para `previewSrc` (lib/audio) */
  previewUrl: string | null;
  title: string;
  artist: string;
  /** de su edición; null si no se sabe */
  year: number | null;
  label: string | null;
  country: string | null;
  /** lista para un <img>; null si no la hay */
  cover: string | null;
};
export type SharedWishes = {
  /** cómo se llama quien la comparte; si no lo ha puesto, su @usuario */
  name: string;
  avatar: string | null;
  /** para enlazar su perfil; null sin 0036 */
  username: string | null;
  /** la está mirando quien la comparte, con su sesión */
  mine: boolean;
  /** en el orden de su dueño; vacía si no tiene ninguno */
  records: SharedRecord[];
};

/** la foto y la portada las escribe cada uno: solo pasan las que son una imagen nuestra, de https o incrustada */
const image = (src: unknown) =>
  typeof src === "string" && /^(https:\/\/|\/covers\/|\/api\/cover\?|data:image\/)/.test(src) ? src : null;
const sound = (src: unknown) => (typeof src === "string" && src.startsWith("https://") ? src : null);
const word = (s: unknown) => (typeof s === "string" && s.trim() ? s : null);

/** lo que contesta `wishlist_by_code`; null si ese enlace no abre nada */
export function readSharedWishes(reply: unknown): SharedWishes | null {
  const r = reply as { name?: unknown; avatar?: unknown; username?: unknown; mine?: unknown; records?: unknown } | null;
  if (!r || typeof r.name !== "string") return null;
  return {
    name: r.name,
    avatar: image(r.avatar),
    username: word(r.username),
    mine: r.mine === true,
    records: (Array.isArray(r.records) ? r.records : []).map((d) => ({
      slug: word(d.slug),
      discogsId: d.discogs_id || null,
      genre: word(d.genre),
      previewUrl: sound(d.preview),
      title: d.title,
      artist: d.artist,
      year: d.year || null,
      label: word(d.label),
      country: word(d.country),
      cover: throughOurCover(image(d.cover)) ?? null,
    })),
  };
}

/** lo que se pregunta a quien la mira sin cuenta, al llegar al final */
export const ASK = "¿Y tú, qué discos quieres?";

/** lo que se lee al pegarlo en un chat; de escucharlos solo se habla si alguno suena */
export function wishWords({ name, records }: SharedWishes): { title: string; description: string } {
  const n = records.length;
  const one = n === 1;
  const heard = records.some((r) => r.previewUrl) ? ` Ábrela y ${one ? "escúchalo" : "escúchalos"}.` : "";
  return {
    title: `Los deseos de ${name}`,
    description: n === 0 ? "Todavía no tiene discos." : `${n} ${one ? "vinilo" : "vinilos"} que le haría ilusión tener.${heard}`,
  };
}
