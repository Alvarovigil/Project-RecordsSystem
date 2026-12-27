"use client";

import { useToast } from "@/components/ui/Toast";
import { useIsVisitor } from "@/hooks/useSession";
import type { useLibrary } from "@/hooks/useLibrary";
import { useLibrarySaves } from "@/hooks/useLibrarySaves";
import { coverFor } from "@/lib/cover";
import type { Vinyl } from "@/lib/types";

/**
 * Lo que se puede hacer con un disco abierto, desde la pantalla que sea.
 *
 * Un disco tuyo perdía sus acciones según por dónde se abriera: en la
 * colección se podía borrar, cambiar de portada o meter en un rack nuevo, y en
 * tu propio perfil no. Es el mismo disco, así que hace lo mismo en todas.
 */
export function useRecordActions(lib: ReturnType<typeof useLibrary>, vinyl: Vinyl | null) {
  const { collections, saveToList, createList } = useLibrarySaves(lib);
  const toast = useToast();
  const visitor = useIsVisitor();
  const yours = visitor ? undefined : lib.own.find((v) => v.id === vinyl?.id);

  return {
    // con tu portada, si has elegido una
    vinyl: vinyl && (yours ?? vinyl),
    canEdit: Boolean(yours),
    collections,
    activeListId: "",
    coverOf: (id: string) => {
      const v = lib.releases.find((x) => x.id === id);
      return v ? coverFor(v) : null;
    },
    onCreateList: createList,
    onAddTo: (listId: string, v: Vinyl) => saveToList(v, listId),
    onRemoveFromList: (listId: string, v: Vinyl) => void lib.removeFromList(listId, v.id),
    onDelete: (v: Vinyl) => void lib.deleteRelease(v.id),
    onChangeCover: yours
      ? (v: Vinyl, cover: string) =>
          // si falla ya lo dice useLibrary, con «Reintentar»
          void lib.setCover(v, cover).then((ok) => {
            if (ok) toast.show("Portada cambiada", { media: { src: cover } });
          })
      : undefined,
  };
}
