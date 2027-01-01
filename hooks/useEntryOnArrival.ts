"use client";

import { useEffect, useState } from "react";
import { openEntry, useEntryAsk, type EntryAsk } from "@/lib/entry-door";

/** las pantallas que ya la han enseñado, hasta que se recargue la página */
const shown = new Set<string>();

/**
 * La ventana de entrar al llegar a una pantalla que es de cada cual; una sola vez.
 *
 * Devuelve si ya se ha cerrado: lo que la pantalla diga por su cuenta espera a
 * eso, y no se lee dos veces lo mismo.
 */
export function useEntryOnArrival(ask: EntryAsk & { next: string }, ready: boolean): boolean {
  const open = useEntryAsk() !== null;
  const [asked, setAsked] = useState(() => shown.has(ask.next));
  useEffect(() => {
    if (!ready || shown.has(ask.next)) return;
    // primero se ve lo que hay detrás
    const t = setTimeout(() => {
      if (openEntry(ask)) shown.add(ask.next);
      setAsked(true);
    }, 700);
    return () => clearTimeout(t);
  }, [ask, ready]);
  return asked && !open;
}
