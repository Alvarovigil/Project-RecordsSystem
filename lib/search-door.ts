"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * La puerta del buscador: hay uno solo, y se abre desde cualquier pantalla.
 *
 * Antes «Buscar» llevaba a Explorar, que tenía otro distinto, y desde la
 * colección se abría este. Ahora quien quiera buscar llama a `openSearch` y el
 * buscador sale encima de donde esté. La estantería lo pinta ella (sabe girar
 * hasta el disco elegido) y por eso se apunta con `useSearchOwner`; en las
 * demás lo pone `SearchHost`.
 */
export type SearchMode = "vinyls" | "people" | "racks";
export type SearchAsk = {
  /** la frase con la que abrirse */
  query?: string;
  mode?: SearchMode;
  /** directo a la cámara */
  scan?: boolean;
};

let ask: SearchAsk | null = null;
let owner: ((ask: SearchAsk) => void) | null = null;
const subs = new Set<() => void>();
const set = (next: SearchAsk | null) => {
  ask = next;
  subs.forEach((f) => f());
};

export function openSearch(next: SearchAsk = {}) {
  if (owner) owner(next);
  else set(next);
}

export const closeSearch = () => {
  if (ask) set(null);
};

/** esta pantalla trae su propio buscador montado; con null, el de todas */
export function useSearchOwner(open: ((ask: SearchAsk) => void) | null) {
  useEffect(() => {
    if (!open) return;
    owner = open;
    return () => {
      if (owner === open) owner = null;
    };
  });
}

export function useSearchAsk() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    () => ask,
    () => null,
  );
}
