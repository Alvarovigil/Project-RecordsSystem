"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Algo que se enseña una sola vez por persona y dispositivo: la explicación
 * del escáner, una ayuda que señala un botón.
 *
 * `seen` es `null` mientras no se sabe (en el servidor y en el primer render),
 * para que no parpadee la ayuda a quien ya la vio: hasta saberlo, no se pinta
 * nada.
 */
export function useOnce(key: string): [seen: boolean | null, markSeen: () => void] {
  const [seen, setSeen] = useState<boolean | null>(null);
  useEffect(() => {
    try {
      setSeen(localStorage.getItem(`rackr.once.${key}`) === "1");
    } catch {
      setSeen(true); // sin almacenamiento, mejor no insistir cada vez
    }
  }, [key]);
  const markSeen = useCallback(() => {
    setSeen(true);
    try {
      localStorage.setItem(`rackr.once.${key}`, "1");
    } catch {
      /* se volverá a ver: no pasa nada */
    }
  }, [key]);
  return [seen, markSeen];
}
