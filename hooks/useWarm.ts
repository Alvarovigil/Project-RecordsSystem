"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * Lo que la aplicación ya sabe al abrir una pantalla, desde el primer render.
 *
 * Al hidratar se empieza por lo mismo que pintó el servidor, que no sabe nada
 * (`cold`); al navegar dentro de la app, por lo sabido. `get` tiene que
 * devolver siempre el mismo objeto mientras no cambie.
 */
export const useWarm = <T,>(get: () => T, cold: T): T => useSyncExternalStore(never, get, () => cold);
