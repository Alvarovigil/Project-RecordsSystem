"use client";

import { useEffect } from "react";
import { openEntry, type EntryAsk } from "@/lib/entry-door";

/** las pantallas que ya la han enseñado, hasta que se recargue la página */
const shown = new Set<string>();

/** La ventana de entrar al llegar a una pantalla que es de cada cual; una sola vez. */
export function useEntryOnArrival(ask: EntryAsk & { next: string }, ready: boolean) {
  useEffect(() => {
    if (!ready || shown.has(ask.next)) return;
    // primero se ve lo que hay detrás
    const t = setTimeout(() => {
      if (openEntry(ask)) shown.add(ask.next);
    }, 700);
    return () => clearTimeout(t);
  }, [ask, ready]);
}
