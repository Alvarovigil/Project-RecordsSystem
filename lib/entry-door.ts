"use client";

import { useSyncExternalStore } from "react";

/**
 * La ventana de entrar: hay una sola, y se abre encima de donde se esté.
 *
 * Quien necesite una cuenta llama a `openEntry` con lo que se iba a hacer. La
 * pinta `EntryHost`, que va con las barras (`SiteBars`); donde no hay barras
 * (un enlace de deseos) no hay ventana, y `openEntry` lo dice para que se vaya
 * a /entrar.
 */
export type EntryAsk = {
  title?: string;
  body?: string;
  /** a dónde se vuelve ya con cuenta; si no, a donde se está */
  next?: string;
};

let ask: EntryAsk | null = null;
let hosts = 0;
const subs = new Set<() => void>();
const set = (next: EntryAsk | null) => {
  ask = next;
  subs.forEach((tell) => tell());
};

/** falso si en esta pantalla no hay quien la pinte */
export function openEntry(next: EntryAsk = {}): boolean {
  if (hosts === 0) return false;
  // con una ya abierta, la primera dice lo que se iba a hacer
  if (!ask) set(next);
  return true;
}

export const closeEntry = () => {
  if (ask) set(null);
};

/**
 * En las pantallas que son de cada cual la invitación está siempre delante
 * (`EntryGate`): pedirla otra vez desde la barra solo la señala.
 */
let gate: (() => void) | null = null;
export function holdGate(point: () => void) {
  gate = point;
  return () => {
    if (gate === point) gate = null;
  };
}
/** falso si no hay ninguna delante */
export function pointAtGate(): boolean {
  gate?.();
  return gate !== null;
}

/** quien la pinta se apunta mientras está puesto */
export function hostEntry() {
  hosts++;
  return () => {
    hosts--;
    if (hosts === 0) ask = null;
  };
}

export const useEntryAsk = () =>
  useSyncExternalStore(
    (tell) => {
      subs.add(tell);
      return () => void subs.delete(tell);
    },
    () => ask,
    () => null,
  );

/** La colección de ejemplo no es de nadie: para tener una, la propia. */
export const OWN: EntryAsk & { next: string } = {
  title: "Crea tu propia colección",
  body: "Esta es de ejemplo. Entra y empieza la tuya con los discos que tienes.",
  next: "/coleccion",
};
