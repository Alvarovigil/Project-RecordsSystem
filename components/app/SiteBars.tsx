"use client";

import { useEffect } from "react";
import Link from "@/components/ui/LayerLink";
import { usePathname } from "next/navigation";
import { useDevice } from "@/hooks/useDevice";
import { useIsVisitor, useSession } from "@/hooks/useSession";
import { OWN } from "@/lib/entry-door";
import { isShelf } from "@/lib/shelf-address";
import EnterButton from "./EnterButton";
import EntryHost from "./EntryHost";
import TabBar from "./TabBar";
import TopNav from "./TopNav";
import VisitorMark from "./VisitorMark";

/**
 * La navegación de todo el sitio, la misma en la portada y en la aplicación.
 *
 * Arriba donde hay cursor, abajo donde hay pulgar. Sin cuenta, en el teléfono,
 * además una barra arriba con «Entrar»: abajo no hay sitio para él. Trae
 * también la ventana de entrar.
 *
 * Before the device is measured, both bars — and CSS picks. `useDevice` can
 * only answer in the browser, so the server's guess is "desktop" and a phone
 * on a slow connection spent its first seconds under the desktop bar. A
 * breakpoint is right on the very first frame and needs no JavaScript; once the
 * measurement exists it decides (it knows about pointers and a phone lying on
 * its side, which a width cannot).
 */
export default function SiteBars({
  transparent = false,
  top = true,
}: {
  /** las de arriba flotan sobre lo que hay debajo, sin fondo */
  transparent?: boolean;
  /** la de arriba del ordenador */
  top?: boolean;
}) {
  const { isPhone, measured } = useDevice();
  const pathname = usePathname();
  const { available, loading } = useSession();
  const visitor = useIsVisitor();

  // una sesión que parecía buena y no lo era, o que se acaba de cerrar
  useEffect(() => {
    if (available && !loading) document.documentElement.toggleAttribute("data-visitor", visitor);
  }, [available, loading, visitor]);

  return (
    <>
      <VisitorMark />
      {top && (!measured || !isPhone) && (
        <div className={measured ? "contents" : "hidden md:contents"}>
          <TopNav transparent={transparent} />
        </div>
      )}
      {(!measured || isPhone) && (
        <div className={measured ? "contents" : "contents md:hidden"}>
          {/* /entrar ya es la puerta */}
          {pathname !== "/entrar" && <GuestBar shelf={isShelf(pathname)} />}
          <TabBar />
        </div>
      )}
      <EntryHost />
    </>
  );
}

/** Sin cuenta, en el teléfono: la marca y «Entrar». Se va al bajar, con la página. */
function GuestBar({ shelf }: { shelf: boolean }) {
  return (
    <div
      // por encima de la cabecera de la estantería, que es fija y llega hasta arriba
      className="visitor-only absolute inset-x-0 top-0 z-[41] px-4"
      style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
    >
      <div className="flex h-[3.25rem] items-center justify-between">
        <Link href="/" aria-label="Rackr Club, inicio" className="hit">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img data-nav-mark src="/logo.svg" alt="" className="h-[14px] w-auto" />
        </Link>
        {/* en la de ejemplo, la salida es tener la propia */}
        {shelf ? <EnterButton label="Crear la mía" ask={OWN} /> : <EnterButton />}
      </div>
    </div>
  );
}
