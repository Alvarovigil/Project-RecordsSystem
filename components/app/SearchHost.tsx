"use client";

import dynamic from "next/dynamic";
import { Suspense, useEffect, useLayoutEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useDevice } from "@/hooks/useDevice";
import { leaveLayers } from "@/hooks/useBackToClose";
import { SCAN_PARAM, SEARCH_PARAM, useIsVisitor } from "@/hooks/useSession";
import { willClose } from "@/lib/go";
import { closeSearch, openSearch, useSearchAsk } from "@/lib/search-door";

const load = () => import("@/components/search/AppSearch");
const AppSearch = dynamic(load, { ssr: false });

/** la estantería trae su propio buscador, que sabe girar hasta el disco */
const hasOwnSearch = (pathname: string) => /^\/(coleccion|demo)(\/|$)/.test(pathname);

/**
 * El buscador de todas las pantallas que no son la estantería.
 *
 * Vive en el armazón, encima de lo que haya: buscar no te saca de donde estás.
 * El código llega la primera vez que hace falta, y se pide en cuanto la página
 * se queda tranquila para que escribir en la nada no espere.
 */
export default function SearchHost() {
  const ask = useSearchAsk();
  const pathname = usePathname();
  const { isPhone, measured } = useDevice();
  const visitor = useIsVisitor();
  // sin cuenta la estantería es un fondo (EntryGate): se busca con este
  const own = hasOwnSearch(pathname) && !visitor;

  useEffect(() => {
    if (!measured || isPhone || own) return;
    const t = setTimeout(() => void load(), 2500);
    return () => clearTimeout(t);
  }, [measured, isPhone, own]);

  // en otra pantalla ya no pinta nada: se va en el mismo pintado en que llega.
  // Si se ha salido tocando un resultado, lo cierra el viaje, que sabe cuándo hay pantalla
  useLayoutEffect(() => {
    if (!willClose()) closeSearch();
  }, [pathname]);

  return (
    <>
      <Suspense fallback={null}>
        <FromAddress own={own} />
      </Suspense>
      {ask && !own && <AppSearch ask={ask} onClose={closeSearch} />}
    </>
  );
}

/**
 * `?buscar=<frase>`: se vuelve de /entrar al buscador que se dejó, con su
 * frase. También las direcciones de cuando Explorar tenía el suyo (`?q=`), que
 * alguien puede haber guardado. Se limpian al leerse.
 */
function FromAddress({ own }: { own: boolean }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const phrase = params.get(SEARCH_PARAM) ?? (pathname === "/explorar" ? params.get("q") : null);
  const scan = Boolean(params.get(SCAN_PARAM));
  useEffect(() => {
    if (own || (phrase === null && !scan)) return;
    leaveLayers(() => {
      const url = new URL(window.location.href);
      for (const k of [SEARCH_PARAM, SCAN_PARAM, "q"]) url.searchParams.delete(k);
      // sin el estado de Next: así el router se entera y el parámetro se va
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      const query = phrase?.trim() ?? "";
      openSearch({ query: query === "1" ? "" : query, scan });
    });
  }, [own, phrase, scan]);
  return null;
}
