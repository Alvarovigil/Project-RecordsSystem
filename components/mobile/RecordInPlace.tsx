"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { useRecordLayer } from "@/lib/record-layer";

/**
 * La ficha del único disco de una lista, puesta en la propia pantalla.
 *
 * No es una capa: no hay lista a la que volver, así que no se cierra ni gasta
 * un «atrás». Queda por debajo de la cabecera y de la barra, que siguen a mano.
 */
export default function RecordInPlace({
  label,
  recordId = null,
  top,
  children,
}: {
  label: string;
  recordId?: string | null;
  /** lo que ocupa la cabecera, sin contar el margen del sistema */
  top: string;
  children: React.ReactNode;
}) {
  useRecordLayer(true, recordId);
  const [moved, setMoved] = useState(false);
  return (
    <motion.section
      aria-label={label}
      data-in-place
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-20 bg-ink text-paper"
    >
      <div
        data-scrollable
        onScroll={(e) => setMoved(e.currentTarget.scrollTop > 8)}
        className="scroll-y h-full overflow-y-auto overflow-x-clip pb-chrome"
      >
        {children}
      </div>
      {/* la cabecera se lee sobre cualquier portada; y al subir, más: pasa por debajo */}
      <div
        aria-hidden
        className="scrim-top pointer-events-none absolute inset-x-0 top-0"
        style={{ height: `calc(var(--safe-top) + ${top} + 0.75rem)` }}
      />
      <div
        aria-hidden
        className={`scrim-top pointer-events-none absolute inset-x-0 top-0 transition-opacity duration-base ease-out ${moved ? "" : "opacity-0"}`}
        style={{ height: `calc(var(--safe-top) + ${top} + 4rem)` }}
      />
    </motion.section>
  );
}
