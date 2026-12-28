"use client";

import { motion } from "framer-motion";
import type { ReactNode, RefObject } from "react";
import Dots from "@/components/ui/Dots";

const ROUND =
  "pressable hit flex h-9 w-9 items-center justify-center rounded-full backdrop-blur-xl transition";
const GLASS = "bg-paper/[0.12] text-paper/80 hover:bg-paper/25 hover:text-paper";

/**
 * La barra del disco abierto en la estantería de escritorio: qué se puede hacer
 * con él, y la salida. Quien la usa decide qué lleva.
 *
 * Va justo debajo de la funda, mida lo que mida (`--cover-half`): al 78 % de la
 * ventana caía encima de ella en las pantallas altas. Y por encima del menú de
 * la portada (z-20), que la cubre entera y se tragaba las pulsaciones.
 */
export default function DiscBar({
  specs = null,
  onShare,
  menu,
  onClose,
  closeRef,
  children,
}: {
  /** la ficha; null si de este disco no hay */
  specs?: { open: boolean; onToggle: () => void } | null;
  onShare?: () => void;
  /** los tres puntos */
  menu?: { button: RefObject<HTMLButtonElement | null>; open: boolean; onToggle: () => void; label: string };
  onClose?: () => void;
  closeRef?: (el: HTMLButtonElement | null) => void;
  /** más cápsulas (DiscPill), entre la ficha y los redondos */
  children?: ReactNode;
}) {
  return (
    <div className="shelf-pair-centre pointer-events-none absolute inset-0 z-30">
      <motion.div
        initial={{ opacity: 0, x: "-50%", y: -4 }}
        animate={{ opacity: 1, x: "-50%", y: 0 }}
        transition={{ duration: 0.4 }}
        style={{ top: "calc(50% + var(--cover-half, 21vw) + var(--sleeve-gap, 16px))" }}
        className="pointer-events-auto absolute left-1/2 [@media(max-height:800px)]:[--sleeve-gap:8px] flex items-center gap-2"
      >
        {/* rellena mientras la ficha está fuera: también dice en cuál de los dos
            estados se está */}
        {specs && (
          <DiscPill onClick={specs.onToggle} expanded={specs.open} on={specs.open}>
            Ficha
          </DiscPill>
        )}
        {children}
        {onShare && (
          <button onClick={onShare} aria-label="Compartir" className={`${ROUND} ${GLASS}`}>
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path
                d="M8 10V2.4 M5 5.2 L8 2.2 L11 5.2 M3.4 8.6v3.8a1.2 1.2 0 0 0 1.2 1.2h6.8a1.2 1.2 0 0 0 1.2-1.2V8.6"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        )}
        {menu && (
          <button
            ref={menu.button}
            onClick={menu.onToggle}
            aria-label={menu.label}
            aria-haspopup
            aria-expanded={menu.open}
            className={`${ROUND} ${menu.open ? "bg-paper text-ink" : GLASS}`}
          >
            <Dots />
          </button>
        )}
        {onClose && (
          <button ref={closeRef} onClick={onClose} aria-label="Cerrar el disco" className={`${ROUND} ${GLASS}`}>
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden>
              <path
                d="M2.5 2.5 L11.5 11.5 M11.5 2.5 L2.5 11.5"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinecap="round"
              />
            </svg>
          </button>
        )}
      </motion.div>
    </div>
  );
}

/**
 * Una acción con palabra. De cristal y no con un filo: la funda llega casi al
 * pie de la ventana, y sobre una foto clara un filo desaparece.
 */
export function DiscPill({
  onClick,
  on = false,
  expanded,
  disabled,
  children,
}: {
  onClick: () => void;
  on?: boolean;
  expanded?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-expanded={expanded}
      disabled={disabled}
      className={`hit flex h-9 items-center whitespace-nowrap rounded-full label transition ${
        disabled ? "px-2" : "pressable px-4 backdrop-blur-xl"
      } ${
        // sin nada que pulsar es un dato, no un botón apagado
        disabled ? "text-content-muted" : on ? "bg-paper text-ink" : "bg-paper/[0.14] text-paper/90 hover:bg-paper/25"
      }`}
    >
      {children}
    </button>
  );
}
