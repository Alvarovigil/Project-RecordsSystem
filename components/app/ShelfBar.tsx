"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Lo que la estantería le pide a la barra de arriba.
 *
 * La barra es una sola y vive en AppShell, así que no se vuelve a montar al
 * cambiar de sitio. Cuando la estantería traía la suya, al ir a Colección se
 * iba una y llegaba otra: la cuenta y la campana parpadeaban.
 */
type Asked = { quiet: boolean; hidden: boolean; onSearch?: () => void };
const NOTHING: Asked = { quiet: false, hidden: false };
const SLOT = "top-nav-slot";

let asked = NOTHING;
const heard = new Set<() => void>();
const ask = (next: Asked) => {
  asked = next;
  heard.forEach((tell) => tell());
};
const listen = (tell: () => void) => {
  heard.add(tell);
  return () => void heard.delete(tell);
};

export const useShelfBar = () => useSyncExternalStore(listen, () => asked, () => NOTHING);

/** el hueco, en la barra */
export const ShelfBarSlot = () => <div id={SLOT} className="contents" />;

/** Pone sus controles en la barra mientras está en pantalla. */
export default function ShelfBar({
  quiet = false,
  hidden = false,
  onSearch,
  children,
}: {
  /** las teclas son de otra cosa: escribir no abre el buscador */
  quiet?: boolean;
  /** hay algo a pantalla completa */
  hidden?: boolean;
  /** la estantería tiene su propio buscador, que sabe girar hasta el disco */
  onSearch?: () => void;
  children?: ReactNode;
}) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => setSlot(document.getElementById(SLOT)), []);
  const search = useRef(onSearch);
  useLayoutEffect(() => {
    search.current = onSearch;
  });
  useLayoutEffect(() => ask({ quiet, hidden, onSearch: () => search.current?.() }), [quiet, hidden]);
  useLayoutEffect(() => () => ask(NOTHING), []);
  return slot && createPortal(children, slot);
}
