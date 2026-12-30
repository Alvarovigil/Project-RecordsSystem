import type { Notification } from "@/lib/data/types";
import { artistHref } from "@/lib/artist";
import { artistText } from "@/lib/record-text";
import { wishPath } from "@/lib/wish-link";

/**
 * Lo que dice una notificación y a dónde lleva. Es lo mismo en la campana y en
 * el móvil, así que lo escriben los dos desde aquí. Quién lo ha hecho va
 * delante, en negrita, y lo pone cada uno.
 */
type Notice = Pick<Notification, "kind" | "listTitle" | "listSlug" | "listOwner" | "listKind" | "wishCode"> & {
  actor: { username: string };
  release?: { slug: string; title: string; artist: string };
};

/** un trozo de la frase: texto, o algo con nombre, que lleva a su sitio si lo tiene */
export type NoticePart = string | { what: "rack" | "record" | "artist" | "wishes"; name: string; href?: string };

/**
 * La frase en trozos. Cada cosa que se nombra lleva a sí misma: el rack al
 * rack, el disco a su ficha. Lo que ya no se puede abrir (un rack que han
 * hecho privado) llega sin dirección, y se queda en texto.
 */
export function noticeParts({ kind, listTitle, listSlug, listOwner, listKind, release, wishCode }: Notice): NoticePart[] {
  const rack = (without: string, before = ""): NoticePart[] =>
    listTitle
      ? [
          before,
          { what: "rack", name: listTitle, href: listSlug && listOwner ? `/u/${listOwner}/${listSlug}` : undefined },
        ]
      : [without];
  const record: NoticePart[] | null = release
    ? [
        { what: "record", name: release.title, href: recordHref(release.slug) },
        ", de ",
        { what: "artist", name: artistText(release.artist), href: artistHref(release.artist) ?? undefined },
      ]
    : null;
  switch (kind) {
    case "follow":
      return ["ha empezado a seguirte"];
    case "invite":
      if (listKind === "collection") return ["quiere compartir su colección contigo"];
      return ["te invita a editar ", ...rack("un rack")];
    case "added-to-list":
      return ["ha añadido ", ...(record ? [...record, ","] : ["un disco"]), " a ", ...(listKind === "collection" ? ["vuestra colección"] : rack("un rack que compartís"))];
    case "saved-list":
      return ["se ha guardado ", ...rack("uno de tus racks")];
    case "liked-list":
      return ["le ha dado a me gusta en ", ...rack("uno de tus racks")];
    case "recommendation":
      return ["te recomienda ", ...(record ?? rack("algo", "el rack "))];
    case "shared-wishlist":
      return [
        "comparte contigo ",
        { what: "wishes", name: "su lista de deseos", href: wishCode ? wishPath(wishCode) : undefined },
      ];
  }
}

/** la misma frase, seguida: es la que sale en el aviso del móvil */
export const noticeText = (n: Notice): string =>
  noticeParts(n)
    .map((p) => (typeof p === "string" ? p : p.what === "rack" ? `«${p.name}»` : p.name))
    .join("");

export const recordHref = (slug: string) => `/disco/${encodeURIComponent(slug)}`;

/** el aviso del móvil solo se puede tocar entero: abre lo más útil de cada uno */
export function noticeHref({ kind, actor, listSlug, listOwner, release, wishCode }: Notice): string {
  if (wishCode) return wishPath(wishCode);
  // se contesta ahí, y el rack puede ser privado hasta que se acepta
  if (kind === "invite") return "/actividad";
  if (kind === "follow" && actor.username) return `/u/${actor.username}`;
  if (kind === "recommendation" && release) return recordHref(release.slug);
  if (listSlug && listOwner) return `/u/${listOwner}/${listSlug}`;
  return "/actividad";
}
