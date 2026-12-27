import type { ListVisibility } from "@/lib/data/types";

/**
 * Visibility in words people use, not in database enums.
 *
 * "Unlisted" means nothing to anyone; "cualquiera con el enlace" is the same
 * setting described by what it does.
 */
export const VISIBILITY: Record<ListVisibility, { label: string; short: string; help: string; confirm: string }> = {
  public: {
    label: "Cualquiera",
    short: "Público",
    help: "Aparece en tu perfil y puede salir en Explorar.",
    confirm: "Ahora es público",
  },
  unlisted: {
    label: "Solo con el enlace",
    short: "Con enlace",
    help: "No sale en tu perfil ni en las búsquedas, pero quien tenga el enlace entra.",
    confirm: "Ahora solo se ve con el enlace",
  },
  private: {
    label: "Solo tú",
    short: "Privado",
    help: "Nadie más lo ve, ni con el enlace.",
    confirm: "Ahora es privado",
  },
};
