"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import RetryImg from "@/components/ui/RetryImg";

/** Una funda en blanco: el sitio de un disco que todavía no se ha elegido. */
export const BLANK = "rounded-[3px] border border-line bg-surface-raised";
/** el abanico cuando aún no hay nada que enseñar */
export const BLANKS: FanItem[] = ["a", "b", "c"].map((key) => ({ key, src: null }));

export type FanItem = { key: string; src: string | null };

/**
 * Unas fundas en abanico, siempre alrededor del centro.
 *
 * Es el dibujo de toda la llegada: en la bienvenida pasan solas, con los gustos
 * se van sumando y al final son tus tres favoritos.
 */
export default function Fan({ items, size }: { items: FanItem[]; /** cualquier medida de CSS */ size: string }) {
  const still = useReducedMotion();
  const spring = still ? { duration: 0 } : { type: "spring" as const, stiffness: 210, damping: 27 };
  return (
    <div aria-hidden className="relative mx-auto" style={{ width: size, height: size }}>
      <AnimatePresence initial={false}>
        {items.map((item, i) => {
          const k = i - (items.length - 1) / 2;
          const far = Math.abs(k);
          return (
            <motion.div
              key={item.key}
              className="absolute inset-0"
              style={{ zIndex: 10 - Math.round(far * 2) }}
              initial={{ opacity: 0, x: `${(k + 0.6) * 44}%`, scale: 0.7, rotate: k * 5 }}
              animate={{ opacity: 1, x: `${k * 44}%`, y: `${far * far * 3.5}%`, scale: 1 - far * 0.11, rotate: k * 5 }}
              exit={{ opacity: 0, scale: 0.7, transition: { duration: still ? 0 : 0.25 } }}
              transition={spring}
            >
              {item.src ? (
                <RetryImg
                  src={item.src}
                  alt=""
                  draggable={false}
                  className="h-full w-full rounded-[3px] bg-surface-raised object-cover shadow-[0_18px_44px_rgba(0,0,0,0.55)]"
                />
              ) : (
                <span className={`block h-full w-full ${BLANK}`} />
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
