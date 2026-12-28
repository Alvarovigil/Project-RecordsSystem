import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { useRepository } from "@/hooks/useRepository";

/**
 * El enlace que se quedó dado con la lista de deseos ya vacía.
 *
 * Vacía no hay nada que compartir, pero el enlace sigue abriendo y tiene que
 * poder quitarse. Se pregunta sin crearlo, que es lo que haría abrir su hoja.
 * Devuelve cómo quitarlo, o `undefined` si no hay ninguno. `again`: al cambiar,
 * vuelve a preguntar.
 */
export function useWishLinkLeft(ask: boolean, again: boolean): (() => void) | undefined {
  const repo = useRepository();
  const toast = useToast();
  const [left, setLeft] = useState(false);

  useEffect(() => {
    if (!ask) return setLeft(false);
    let alive = true;
    repo.wishLink().then(
      (l) => alive && setLeft(Boolean(l)),
      () => {}, // sin conexión: se vuelve a preguntar al abrir la columna
    );
    return () => {
      alive = false;
    };
  }, [repo, ask, again]);

  const stop = useCallback(async () => {
    try {
      await repo.stopSharingWishes();
      setLeft(false);
      toast.show("Ya no se comparte: el enlace no se abre");
    } catch {
      toast.show("No se ha podido quitar el enlace.", {
        tone: "error",
        action: { label: "Reintentar", onClick: () => void stop() },
      });
    }
  }, [repo, toast]);

  return left ? () => void stop() : undefined;
}
