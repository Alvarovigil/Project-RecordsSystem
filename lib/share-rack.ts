import type { ListVisibility } from "@/lib/data/types";

type Rack = { slug: string; visibility: ListVisibility; owner: { username: string } };

/**
 * Lo que se puede compartir de un rack.
 *
 * La imagen se dibuja en el servidor y solo si el rack es público: en los
 * demás no se ofrece, se queda el enlace y se dice a quién le abre.
 */
export function shareOfRack({ slug, visibility, owner }: Rack): { image?: string; note?: string } {
  if (visibility === "public")
    return {
      image: `/api/share/list?user=${encodeURIComponent(owner.username)}&list=${encodeURIComponent(slug)}`,
    };
  return {
    note:
      visibility === "private"
        ? "Este rack es privado: el enlace solo funciona para quien ya puede verlo."
        : "Este rack no es público: solo lo ve quien tenga el enlace.",
  };
}
