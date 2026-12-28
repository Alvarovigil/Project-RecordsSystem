import type { Notification } from "@/lib/data/types";
import { wishPath } from "@/lib/wish-link";

/**
 * Lo que dice una notificación y a dónde lleva. Es lo mismo en la campana y en
 * el móvil, así que lo escriben los dos desde aquí. Quién lo ha hecho va
 * delante, en negrita, y lo pone cada uno.
 */
type Notice = Pick<Notification, "kind" | "listTitle" | "listSlug" | "listOwner" | "wishCode"> & {
  actor: { username: string };
  release?: { slug: string; title: string; artist: string };
};

export function noticeText({ kind, listTitle, release }: Notice): string {
  const rack = listTitle ? `«${listTitle}»` : null;
  const record = release ? `${release.title}, de ${release.artist}` : null;
  switch (kind) {
    case "follow":
      return "ha empezado a seguirte";
    case "invite":
      return `te invita a editar ${rack ?? "un rack"}`;
    case "added-to-list":
      return `ha añadido ${record ? `${record},` : "un disco"} a ${rack ?? "un rack que compartís"}`;
    case "saved-list":
      return `se ha guardado ${rack ?? "uno de tus racks"}`;
    case "liked-list":
      return `le ha dado a me gusta en ${rack ?? "uno de tus racks"}`;
    case "recommendation":
      return `te recomienda ${record ?? (rack ? `el rack ${rack}` : "algo")}`;
    case "shared-wishlist":
      return "comparte contigo su lista de deseos";
  }
}

export function noticeHref({ kind, actor, listSlug, listOwner, release, wishCode }: Notice): string {
  if (wishCode) return wishPath(wishCode);
  // se contesta ahí, y el rack puede ser privado hasta que se acepta
  if (kind === "invite") return "/actividad";
  if (kind === "follow" && actor.username) return `/u/${actor.username}`;
  if (kind === "recommendation" && release) return `/disco/${encodeURIComponent(release.slug)}`;
  if (listSlug && listOwner) return `/u/${listOwner}/${listSlug}`;
  return "/actividad";
}
