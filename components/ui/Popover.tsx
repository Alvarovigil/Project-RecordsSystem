"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useHydrated } from "@/hooks/useHydrated";

/**
 * Un menú que sale de su botón, para cuando hay ratón.
 *
 * En el teléfono las opciones van en una hoja; aquí, al lado de lo que se ha
 * pulsado. El sitio lo dice quien lo abre, con `className` o `style`: unas
 * veces cuelga de una esquina fija y otras de un botón que se mueve.
 */
export default function Popover({
  open,
  onClose,
  anchor,
  label,
  className = "",
  style,
  children,
}: {
  open: boolean;
  onClose: () => void;
  anchor: React.RefObject<HTMLButtonElement | null>;
  label: string;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  const hydrated = useHydrated();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const button = anchor.current;
    box.current?.querySelector<HTMLElement>("a[href],button")?.focus({ preventScroll: true });
    const outside = (e: PointerEvent) => {
      const at = e.target as Node;
      if (!box.current?.contains(at) && !button?.contains(at)) close.current();
    };
    // antes que nadie: con una ficha debajo, Escape cierra solo el menú
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close.current();
      button?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open, anchor]);

  // el menú de la cuenta también lo pinta el servidor, que no tiene página donde colgarlo
  if (!hydrated) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={box}
          role="group"
          aria-label={label}
          initial={{ opacity: 0, transform: "scale(0.97)" }}
          animate={{ opacity: 1, transform: "scale(1)" }}
          exit={{ opacity: 0, transform: "scale(0.98)", transition: { duration: 0.1 } }}
          transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
          style={style}
          className={`fixed z-[76] rounded-lg bg-surface-overlay shadow-popover outline-none ring-1 ring-inset ring-paper/[0.06] ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
