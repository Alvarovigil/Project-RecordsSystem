"use client";

import { useEffect, useLayoutEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { hostTrips, settleTrip } from "@/lib/go";

/**
 * Quien navega, y quien se entera de que se ha llegado (lib/go).
 *
 * `pending` baja en el mismo pintado en que entra la pantalla nueva o su
 * esqueleto, así que lo que la tapaba se quita sin un fotograma de por medio.
 * También baja si la navegación se descarta («atrás» mientras cargaba).
 */
export default function GoHost() {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  useEffect(
    () =>
      hostTrips(
        (href, how) => start(() => router[how](href)),
        () => toast.show("No hay conexión", { tone: "error" }),
      ),
    [router, toast],
  );
  useLayoutEffect(() => {
    if (!pending) settleTrip();
  }, [pending]);
  return null;
}
