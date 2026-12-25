"use client";

import { useSyncExternalStore } from "react";

const nothing = () => () => {};

/**
 * Si React ya ha relevado al HTML del servidor.
 *
 * Tu biblioteca se lee de este dispositivo en el primer render, y el servidor
 * no la tiene: lo que dependa de ella en una página que el servidor también
 * pinta tiene que empezar diciendo lo mismo que él. Falso en ese primer
 * render y verdadero justo después; al navegar dentro de la app, verdadero
 * desde el principio.
 */
export function useHydrated() {
  return useSyncExternalStore(nothing, () => true, () => false);
}
