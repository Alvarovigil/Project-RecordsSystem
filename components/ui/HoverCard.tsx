"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** se espera un poco para no abrir nada a quien solo pasa por encima… */
const DWELL = 220;
/** …y al salir se deja el tiempo justo de cruzar hasta la tarjeta */
const BRIDGE = 120;
/** con una recién vista, la de al lado sale sin esperar */
const WARM = 400;

let closeOpen: (() => void) | null = null;
let lastSeen = 0;

/**
 * Lo que hay detrás de una fila, al pasar el ratón.
 *
 * Sale a la izquierda de la fila (a la derecha si no cabe) y se puede entrar en
 * ella. Es un adelanto: con el dedo no existe, y lo que enseñe tiene que
 * poder verse también de otra manera.
 *
 * La fila sabe que está abierta con `group-data-[open]/peek`.
 */
export default function HoverCard({
  card,
  children,
  width = 300,
}: {
  /** nada: la fila se queda sin tarjeta */
  card: ((close: () => void) => React.ReactNode) | null;
  children: React.ReactNode;
  width?: number;
}) {
  const row = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<{ top: number; left: number; origin: string } | null>(null);

  const close = useCallback(() => {
    clearTimeout(timer.current);
    setOpen((was) => {
      if (was) lastSeen = Date.now();
      return false;
    });
  }, []);

  const show = () => {
    clearTimeout(timer.current);
    if (open || !card) return;
    const warm = closeOpen !== null || Date.now() - lastSeen < WARM;
    timer.current = setTimeout(
      () => {
        if (closeOpen !== close) closeOpen?.();
        closeOpen = close;
        setAt(null);
        setOpen(true);
      },
      warm ? 0 : DWELL,
    );
  };
  const leave = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(close, BRIDGE);
  };

  useLayoutEffect(() => {
    if (!open || !row.current || !box.current) return;
    const r = row.current.getBoundingClientRect();
    const h = box.current.offsetHeight;
    const left = r.left - width - 8;
    const fits = left >= 12;
    setAt({
      top: Math.max(12, Math.min(r.top + r.height / 2 - h / 2, window.innerHeight - h - 12)),
      left: fits ? left : Math.min(r.right + 8, window.innerWidth - width - 12),
      origin: fits ? "right center" : "left center",
    });
  }, [open, width]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    // la fila se mueve y la tarjeta no: mejor cerrarla que dejarla señalando a otra
    document.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", onKey);
      if (closeOpen === close) closeOpen = null;
    };
  }, [open, close]);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    /* La tarjeta cuelga del body, pero para React sigue dentro de esta caja:
       entrar en ella cuenta como no haber salido. */
    <div
      ref={row}
      data-open={open || undefined}
      className="group/peek"
      onPointerEnter={(e) => e.pointerType === "mouse" && show()}
      onPointerLeave={leave}
      onFocus={(e) => e.target.matches(":focus-visible") && show()}
      onBlur={leave}
    >
      {children}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && card && (
              <motion.div
                ref={box}
                initial={{ opacity: 0, transform: "scale(0.97)" }}
                animate={{ opacity: 1, transform: "scale(1)" }}
                exit={{ opacity: 0, transition: { duration: 0.08 } }}
                transition={{ duration: 0.15, ease: [0.23, 1, 0.32, 1] }}
                // el foco se queda en la ficha, que es donde se sigue
                onMouseDown={(e) => e.preventDefault()}
                style={{
                  width,
                  top: at?.top ?? 0,
                  left: at?.left ?? 0,
                  transformOrigin: at?.origin,
                  visibility: at ? "visible" : "hidden",
                }}
                className="fixed z-[76] rounded-[3px] bg-ink p-4 shadow-popover ring-1 ring-inset ring-line-strong"
              >
                {card(close)}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}
