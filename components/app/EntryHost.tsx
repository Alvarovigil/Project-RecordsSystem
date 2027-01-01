"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useIsVisitor } from "@/hooks/useSession";
import { closeEntry, hostEntry, useEntryAsk } from "@/lib/entry-door";

const load = () => import("./EntryWindow");
const EntryWindow = dynamic(load, { ssr: false });

/** La ventana de entrar, para quien no tiene cuenta: su código solo lo baja él. */
export default function EntryHost() {
  const ask = useEntryAsk();
  const visitor = useIsVisitor();
  const pathname = usePathname();

  useEffect(() => hostEntry(), []);
  // con la página tranquila, para que el primer toque no espere
  useEffect(() => {
    if (!visitor) return;
    const t = setTimeout(() => void load(), 1500);
    return () => clearTimeout(t);
  }, [visitor]);
  // era para lo de la pantalla que se deja
  useEffect(() => closeEntry(), [pathname]);

  return visitor || ask ? <EntryWindow ask={ask} onClose={closeEntry} /> : null;
}
