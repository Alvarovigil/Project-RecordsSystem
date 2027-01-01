"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useHydrated } from "@/hooks/useHydrated";
import { holdGate, type EntryAsk } from "@/lib/entry-door";
import { useSearchAsk } from "@/lib/search-door";
import EntryPitch from "./EntryPitch";

/**
 * Una pantalla que es de cada cual, vista sin cuenta: un fondo quieto con la
 * invitación a entrar delante.
 *
 * No se cierra, y lo de detrás ni se pulsa ni se desplaza: son cosas de ejemplo.
 * Las barras quedan por encima, así que se sale por cualquier otra pestaña.
 */
export default function EntryGate({
  ask,
  ready = true,
  children,
}: {
  ask: EntryAsk;
  /** lo de detrás ya se ve */
  ready?: boolean;
  children: React.ReactNode;
}) {
  const hydrated = useHydrated();
  const searching = useSearchAsk() !== null;
  const card = useRef<HTMLDivElement>(null);

  // como con una hoja abierta: la página no se mueve y la estantería no oye ni
  // la rueda ni las teclas. Con el buscador encima, las teclas son suyas
  useEffect(() => {
    if (searching) return;
    const { dataset } = document.body;
    dataset.sheetOpen = String((Number(dataset.sheetOpen) || 0) + 1);
    return () => {
      const left = (Number(dataset.sheetOpen) || 1) - 1;
      if (left > 0) dataset.sheetOpen = String(left);
      else delete dataset.sheetOpen;
    };
  }, [searching]);

  // «Entrar», en la barra: ya está delante, así que se señala
  useEffect(
    () =>
      holdGate(() => {
        card.current?.querySelector("button")?.focus({ preventScroll: true });
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
          card.current?.animate({ scale: [1, 1.025, 1] }, { duration: 320, easing: "ease-in-out" });
      }),
    [],
  );

  return (
    <>
      <div inert className="isolate">
        {children}
      </div>
      {hydrated &&
        createPortal(
          <div
            className={`fixed inset-0 z-30 flex items-center justify-center bg-ink/40 px-5 transition-opacity duration-500 max-md:pb-[var(--tabbar-h)] max-md:pt-[3.25rem] ${ready ? "delay-200" : "opacity-0"}`}
          >
            <div
              ref={card}
              role="dialog"
              aria-label={ask.title}
              className="w-full max-w-[380px] select-none bg-ink shadow-overlay ring-1 ring-inset ring-paper/[0.05]"
            >
              <EntryPitch ask={ask} />
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
