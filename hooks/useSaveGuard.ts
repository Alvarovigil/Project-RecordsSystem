"use client";

import { useCallback, useRef, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import type { Collection } from "@/lib/collections";
import { asksFirst, findOwned, indexOwned, type Candidate } from "@/lib/owned";
import { singleFlight } from "@/lib/single-flight";
import type { Vinyl } from "@/lib/types";

/** tu biblioteca leída de verdad, o null si no se ha podido leer */
export type ReadLibrary = () => Promise<{ collections: Collection[]; vinilos: Vinyl[] } | null>;

/**
 * Lo que pasa antes de guardar un disco del catálogo, en el buscador del móvil
 * y en el de escritorio.
 *
 *  - una fila se guarda una vez, aunque se pulse dos;
 *  - se mira si ya lo tienes con el contenido de los racks ya leído. Al abrir,
 *    los racks están pero vacíos un momento: preguntar ahí decía «no lo
 *    tienes», y guardarlo en deseos lo sacaba de la colección.
 */
export function useSaveGuard(readLibrary: ReadLibrary) {
  const toast = useToast();
  const once = useRef(singleFlight<number>()).current;
  /** el disco que se está comprobando: su botón ya dice «Guardando…» */
  const [checking, setChecking] = useState<number | null>(null);

  const guard = useCallback(
    <T,>(
      item: Candidate,
      listId: string,
      save: () => Promise<T>,
      /** si se parece a algo tuyo; sin esto, ya se ha decidido y no se pregunta */
      ask?: () => void,
    ): Promise<T | null> =>
      once(item.id, async () => {
        setChecking(item.id);
        const library = await readLibrary().finally(() => setChecking(null));
        if (!library) {
          toast.show("No hemos podido comprobar si ya lo tienes. Prueba otra vez.", { tone: "error" });
          return null;
        }
        const match = findOwned(item, indexOwned(library.collections, library.vinilos));
        if (ask && asksFirst(match, listId)) {
          ask();
          return null;
        }
        return save();
      }),
    [once, readLibrary, toast],
  );

  return { guard, checking };
}
