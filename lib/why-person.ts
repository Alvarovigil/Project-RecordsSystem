import type { SuggestedProfile } from "@/lib/data/types";

/** por qué se te propone a alguien, en una línea: lo que compartís primero */
export const whyPerson = (p: SuggestedProfile): string =>
  p.shared > 0
    ? `${p.shared} ${p.shared === 1 ? "disco" : "discos"} en común`
    : p.mutuals > 0
      ? `Le sigue ${p.mutuals === 1 ? "alguien" : `${p.mutuals} personas`} que sigues`
      : p.followers > 0
        ? `${p.followers} ${p.followers === 1 ? "seguidor" : "seguidores"}`
        : p.bio || "Nuevo por aquí";
