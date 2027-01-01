"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import ShelfApp from "@/components/ShelfApp";
import { useEntryOnArrival } from "@/hooks/useEntryOnArrival";
import { useIsVisitor } from "@/hooks/useSession";
import { FAKE_SESSION } from "@/lib/dev-session";
import { OWN } from "@/lib/entry-door";
import { isBooting, onBootLifted } from "@/lib/launch";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/**
 * De quién es la estantería que se abre: la tuya o, sin cuenta, la de ejemplo.
 *
 * Se sabe al primer render, sin esperar a la red (`useIsVisitor`), y la página
 * es la misma para todos. Cambia de una a otra montándose de nuevo: no comparten
 * nada, y así no asoma un disco de ejemplo en la tuya.
 */
export default function ShelfDoor() {
  const visitor = useIsVisitor();
  // con la sesión simulada o sin cuentas en este sitio, la de este dispositivo
  const mine = isSupabaseConfigured && !FAKE_SESSION && !visitor;
  return (
    <>
      <ShelfApp key={visitor ? "ejemplo" : "tuya"} authenticated={mine} />
      {visitor && <Example />}
    </>
  );
}

const TITLE = "Una colección de ejemplo";

/** lo que tiene de más la de ejemplo: su título y la ventana, encima al llegar */
function Example() {
  const pathname = usePathname();
  const ready = useSyncExternalStore(onBootLifted, () => !isBooting(pathname), () => false);
  useEntryOnArrival(OWN, ready);
  useEffect(() => {
    document.title = document.title.replace("Tu colección", TITLE);
  }, [ready]);
  return null;
}
