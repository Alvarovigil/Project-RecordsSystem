"use client";

import EmptyState from "@/components/ui/EmptyState";
import { openSearch } from "@/lib/search-door";

/** la página existe y el artista no: la salida que sirve es buscarlo */
export default function ArtistMissing() {
  return (
    <EmptyState
      title="No encontramos a este artista"
      body="Puede que el nombre esté mal escrito. Prueba a buscarlo."
      action={{ label: "Buscar", onClick: () => openSearch() }}
      secondary={{ label: "Ir a Explorar", href: "/explorar" }}
    />
  );
}
