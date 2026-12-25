"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
export function useSaveGuard(
  readLibrary: ReadLibrary,
  /** lo que haya que preguntar es de la visita en que se pulsó, no de la siguiente */
  open: boolean,
) {
  const toast = useToast();
  const once = useRef(singleFlight<number>()).current;
  /**
   * Los que se están guardando, desde que se pulsa hasta que el servidor
   * contesta: su botón está ocupado todo ese rato. Si se liberase antes, un
   * «Deshacer» y un «Guardar» seguidos dejaban un botón que no hacía nada.
   */
  const [busy, setBusy] = useState<ReadonlySet<number>>(new Set());
  const visit = useRef(0);
  useEffect(() => {
    if (!open) return;
    return () => {
      visit.current += 1;
    };
  }, [open]);

  const guard = useCallback(
    <T,>(
      item: Candidate,
      listId: string,
      save: () => Promise<T>,
      /** si se parece a algo tuyo; sin esto, ya se ha decidido y no se pregunta */
      ask?: () => void,
    ): Promise<T | null> =>
      once(item.id, async () => {
        const from = visit.current;
        setBusy((all) => new Set(all).add(item.id));
        try {
          const library = await readLibrary();
          if (!library) {
            toast.show("No hemos podido comprobar si ya lo tienes. Prueba otra vez.", { tone: "error" });
            return null;
          }
          const match = findOwned(item, indexOwned(library.collections, library.vinilos));
          if (ask && asksFirst(match, listId)) {
            // cerrado mientras se miraba: no se pregunta, pero se dice que no ha entrado
            if (visit.current === from) ask();
            else toast.show("No se ha añadido: se parece a uno que ya tienes.");
            return null;
          }
          return await save();
        } finally {
          setBusy((all) => {
            const rest = new Set(all);
            rest.delete(item.id);
            return rest;
          });
        }
      }),
    [once, readLibrary, toast],
  );

  return { guard, saving: (id: number | undefined) => id !== undefined && busy.has(id) };
}
