"use client";

import { useEffect, useRef } from "react";
import { createLayerHistory, homeOf, type LayerHandle, type LayerHistory } from "@/lib/layer-history";

/**
 * The system's «atrás» closes what is on top, not the screen under it.
 *
 * On Android the back gesture is the main way out of anything, and on an
 * installed app it was leaving the screen — or closing the app — with a record
 * sheet open on top. An app answers back by closing the sheet, so every layer
 * that covers the screen keeps one entry in the history while it is open.
 *
 * The entries are not managed here, layer by layer: two layers moving in the
 * same tap (close the menu, open the confirmation) raced each other. One
 * coordinator for the whole app owns them — see `lib/layer-history.ts` for
 * how it numbers, closes, batches and cleans up.
 */

const shown = () => window.location.pathname + window.location.search;

/** La dirección de la pantalla que hay puesta, aunque la barra enseñe la de un
 *  disco abierto encima. */
export const screenAddress = () => homeOf(window.history.state) ?? shown();

let coordinator: LayerHistory | null = null;

function layers(): LayerHistory {
  if (coordinator) return coordinator;
  const c = createLayerHistory({
    history: window.history,
    // with the query: a router.replace that only changes `?lista=` is still a
    // new place, and walking back over it would undo it
    path: screenAddress,
    shown,
    reload: () => window.location.reload(),
    defer: (fn) => {
      setTimeout(fn, 0);
    },
    timer: (fn, ms) => {
      const t = setTimeout(fn, ms);
      return () => clearTimeout(t);
    },
  });
  /* En captura, antes que Next: una entrada con la dirección de un disco no es
     un cambio de página, y Next lo tomaría por uno y volvería a montarla. */
  window.addEventListener(
    "popstate",
    (e) => {
      if (homeOf(e.state) === null) return;
      e.stopImmediatePropagation();
      c.pop(e.state);
    },
    true,
  );
  window.addEventListener("popstate", (e) => c.pop(e.state));
  coordinator = c;
  return c;
}

export function useBackToClose(open: boolean, onClose: () => void) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    let layer: LayerHandle;
    /* «atrás» gasta la entrada aunque la capa decida quedarse (pregunta «¿salir
       sin guardar?» y se contesta que no). Se vuelve a pedir antes de avisar:
       si la capa se cierra, se retira sin haber llegado al historial; si se
       queda, el siguiente «atrás» le llega a ella y no a la página. */
    const arm = () => {
      layer = layers().open(() => {
        arm();
        closeRef.current();
      });
    };
    arm();
    return () => layer.close();
  }, [open]);
}

/** Mientras la capa está abierta, su propio enlace en la barra de direcciones. */
export function useLayerAddress(url: string | null) {
  useEffect(() => (url ? layers().address(url) : undefined), [url]);
}

/**
 * Leaving the screen from inside a layer: the layers' entries come out
 * first and `navigate` runs once history has landed on the page under them,
 * so «atrás» from the new page comes straight back to it.
 */
export function leaveLayers(navigate: () => void) {
  if (typeof window === "undefined") return navigate();
  layers().leave(navigate);
}

/**
 * Irse a otra pantalla sin quitar todavía lo que hay abierto encima: la página
 * ocupa la entrada de la capa. Se usa a través de `go` (lib/go).
 */
export function departLayers(navigate: (how: "push" | "replace") => void) {
  layers().depart(navigate);
}

/** Cambiar la dirección de la pantalla con lo que haya abierto encima en su sitio. */
export function moveUnderLayers(write: () => void) {
  if (typeof window === "undefined") return;
  layers().move(write);
}

/** A layer is open, or its entry is still on its way out. */
export function layersBusy(): boolean {
  return typeof window !== "undefined" && layers().busy();
}

/** On mount of the app: a layer mark with nothing open is a leftover. */
export function settleLayers() {
  if (typeof window === "undefined") return;
  layers().settle();
}
