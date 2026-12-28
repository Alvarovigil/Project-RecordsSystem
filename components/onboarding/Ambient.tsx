"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

/**
 * El aire de la llegada: la portada que manda en cada momento, tan desenfocada
 * que solo queda su color. Es el mismo fondo que tienen los perfiles, y cambia
 * con lo que se va eligiendo.
 *
 * Se desenfoca en pequeño y se agranda: a pantalla completa, un desenfoque así
 * de ancho lo nota cualquier teléfono.
 */
export default function Ambient({ src }: { src: string | null }) {
  const still = useReducedMotion();
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <AnimatePresence initial={false}>
        {src && (
          <motion.div
            key={src}
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: still ? 0.2 : 1.4, ease: "easeInOut" }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" draggable={false} className="onboarding-ambient" />
          </motion.div>
        )}
      </AnimatePresence>
      <div className="absolute inset-0 bg-ink/[0.66]" />
    </div>
  );
}
