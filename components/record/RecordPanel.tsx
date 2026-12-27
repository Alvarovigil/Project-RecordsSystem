"use client";

import { motion } from "framer-motion";

/** lo que ocupa: un tercio de la ventana, con un mínimo que se lea en un
 *  portátil y un máximo en pantallas enormes (globals.css) */
export const PANEL = "var(--record-panel)";

/** la parte de la ventana que deja libre, de 0 a 1 */
export function besidePanel(): number {
  const w = window.innerWidth;
  return 1 - Math.min(w / 2, Math.max(480, Math.min(w / 3, 680))) / w;
}

/**
 * La columna de leer, a la derecha.
 *
 * It used to be a square laid over the sleeve, which meant reading the
 * pressing details and looking at the record were the same half-second
 * apart as reading them with your eyes shut. Discogs data is a long
 * column — tracklist, formats, credits, catalogue numbers — and a
 * square the size of a cover is the one shape that cannot hold a long
 * column: everything past the fourth line was a scroll inside a box
 * inside a shelf that also wanted the wheel.
 *
 * A third of the window, with the record sliding over to make room, gives the
 * column its height and keeps the artwork in the same glance. It was half, and
 * on a big screen that was a page of air around twelve song titles.
 *
 * La usan la estantería y «Sonando»: quien la abre es quien hace el sitio.
 * Va dentro de un AnimatePresence.
 */
export default function RecordPanel({
  label,
  onClose,
  children,
}: {
  /** cómo se llama para quien escucha la página */
  label: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <motion.aside
      initial={{ x: "100%" }}
      animate={{ x: 0 }}
      exit={{ x: "100%" }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      aria-label={label}
      style={{ width: PANEL }}
      /* Over the top bar (z-40), not under it. A column of reading
         with the view switch and the search field floating on top of it
         is two screens fighting for the same corner — and the sheet now
         carries its own way out, so nothing up there is needed while it
         is open. */
      className="absolute right-0 top-0 z-[45] h-full border-l border-paper/10 bg-ink/80 backdrop-blur-2xl"
    >
      {/**
       * A way out on the panel itself.
       *
       * There were two already — the capsule under the sleeve turns
       * into "Cerrar la ficha", and Escape takes the half-window back —
       * and neither is where a hand looks. You are reading a column on
       * the right; the control that dismisses it belongs at the top of
       * that column, not eighteen inches away under the artwork you
       * stopped looking at.
       *
       * Its own row rather than floating over the text: a button laid
       * on top of a scroller sits on whatever happens to scroll under
       * it, and the first thing under it here is a heading.
       *
       * No room kept for the top bar, either — the sheet covers it, so
       * the 88px that used to be held at the top was a gap reserved for
       * furniture that is not there.
       */}
      <div className="flex h-full flex-col">
        <div className="shrink-0 px-6 pt-6">
          <button
            onClick={onClose}
            aria-label="Cerrar el panel"
            className="hit pressable flex h-9 w-9 items-center justify-center rounded-full bg-fill-subtle text-paper/50 transition hover:bg-fill hover:text-paper"
          >
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden>
              <path d="M2.5 2.5 L11.5 11.5 M11.5 2.5 L2.5 11.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        {/* the shelf turns the wheel into rotation unless a scroller says
            otherwise — without this the column simply refuses to move */}
        <div data-scrollable className="scroll-y min-h-0 flex-1 overflow-y-auto px-6 pb-10 pt-4">
          {children}
        </div>
      </div>
    </motion.aside>
  );
}
