"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { Vinyl } from "@/lib/types";

/**
 * Qué disco hay abierto encima de la página, y cuál se ha pedido ver.
 *
 * El reproductor es uno para toda la aplicación, así que necesita saber dos
 * cosas de lo que tiene delante: si hay una ficha abierta (para ponerse por
 * encima de ella y no debajo) y de qué disco es (para no abrirla dos veces).
 */
type Layer = { id: string | null };
type State = { layers: Layer[]; asked: Vinyl | null };

let state: State = { layers: [], asked: null };
const EMPTY = state;
const subs = new Set<() => void>();
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};

/** una capa abierta: la ficha de un disco (con su id) o el buscador (sin él) */
export function useRecordLayer(open: boolean, id: string | null = null) {
  useEffect(() => {
    if (!open) return;
    const me: Layer = { id };
    set({ layers: [...state.layers, me] });
    return () => set({ layers: state.layers.filter((l) => l !== me) });
  }, [open, id]);
}

export function useRecordLayers() {
  const s = useSyncExternalStore(subscribe, () => state, () => EMPTY);
  return { over: s.layers.length > 0, top: s.layers.at(-1)?.id ?? null, asked: s.asked };
}

/** pedir la ficha de lo que suena; `null` la cierra */
export const askRecord = (v: Vinyl | null) => set({ asked: v });
