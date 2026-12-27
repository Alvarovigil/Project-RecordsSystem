"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { screenAddress } from "@/hooks/useBackToClose";

/** cuánto se espera a que una pantalla a la que se vuelve recupere su altura */
const PATIENCE_MS = 2500;

const instant = (top: number) => window.scrollTo({ top, behavior: "instant" });

/**
 * Dónde queda la página al cambiar de pantalla.
 *
 * Una pantalla nueva se abre arriba, y «atrás» devuelve a donde se estaba.
 * Next no lo garantiza aquí: al cambiar, el esqueleto de la nueva es más corto
 * que la página de la que se viene, el navegador la deja bajada lo que quepa
 * (justo lo que mide la barra) y Next da esa posición por buena. Y al volver,
 * la posición se recupera antes de que haya contenido donde recuperarla.
 */
export function useScreenScroll(pathname: string) {
  const seen = useRef(new Map<string, number>());
  const from = useRef(pathname);
  /** la pantalla a la que se vuelve, si el cambio lo ha hecho «atrás» */
  const back = useRef<{ path: string; top: number } | null>(null);

  useEffect(() => {
    // la pantalla pintada, no la dirección: durante el cambio van a destiempo
    const onScroll = () => {
      if (!back.current) seen.current.set(from.current, window.scrollY);
    };
    const onPop = () => {
      const path = screenAddress().split("?")[0];
      // cerrar una hoja también es un «atrás», pero no cambia de pantalla
      back.current = path === from.current ? null : { path, top: seen.current.get(path) ?? 0 };
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    // en captura: antes de que Next pinte la pantalla a la que se vuelve
    window.addEventListener("popstate", onPop, true);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("popstate", onPop, true);
    };
  }, []);

  useLayoutEffect(() => {
    if (from.current === pathname) return;
    from.current = pathname;
    const to = back.current?.path === pathname ? back.current.top : 0;
    if (!to) {
      back.current = null;
      if (!window.location.hash) instant(0);
      return;
    }

    const mine = back.current;
    const until = performance.now() + PATIENCE_MS;
    let raf = 0;
    const stop = () => {
      cancelAnimationFrame(raf);
      // otro «atrás» puede haber llegado ya: el suyo no se toca
      if (back.current === mine) back.current = null;
      for (const e of ["wheel", "touchstart", "keydown", "pointerdown"]) window.removeEventListener(e, stop);
    };
    const settle = () => {
      const room = document.documentElement.scrollHeight - window.innerHeight;
      if (room >= to || performance.now() > until) {
        stop();
        instant(to);
      } else raf = requestAnimationFrame(settle);
    };
    // en cuanto alguien toca la página, manda esa persona
    for (const e of ["wheel", "touchstart", "keydown", "pointerdown"])
      window.addEventListener(e, stop, { passive: true });
    settle();
    return stop;
  }, [pathname]);
}
