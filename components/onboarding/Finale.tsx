"use client";

import { useEffect, useRef, useState } from "react";
import { animate, motion, useReducedMotion, type MotionValue } from "framer-motion";
import { haptic } from "@/lib/platform";
import { YouDisc } from "./Stage";

const OUT = [0.16, 1, 0.3, 1] as const;
const THROUGH = [0.7, 0, 0.22, 1] as const;
/** lo que se deja leer antes de abrir, y lo que tarda en abrirse */
const HOLD = 2500;
const OPEN = 1.15;

/**
 * El final: tu vinilo sale del montón, se cierra el anillo y ya está.
 *
 * Luego la aplicación aparece por el agujero del disco, que crece hasta ser la
 * pantalla: lo que has ido haciendo se abre y dentro está tu estantería.
 * Tocando se adelanta.
 */
export default function Finale({
  who,
  title,
  note,
  hole,
  onEnd,
}: {
  who: { name: string; handle: string; photo: string | null };
  title: string;
  note: string;
  /** el radio del agujero, en píxeles: con él se recorta la llegada entera */
  hole: MotionValue<number>;
  onEnd: () => void;
}) {
  const still = useReducedMotion();
  const [opening, setOpening] = useState(false);
  const end = useRef(onEnd);
  useEffect(() => {
    end.current = onEnd;
  });

  useEffect(() => {
    const done = setTimeout(() => haptic("success"), still ? 100 : 1250);
    const open = setTimeout(() => setOpening(true), still ? 1600 : HOLD);
    return () => {
      clearTimeout(done);
      clearTimeout(open);
    };
  }, [still]);

  useEffect(() => {
    if (!opening) return;
    if (still) {
      const t = setTimeout(() => end.current(), 260);
      return () => clearTimeout(t);
    }
    // la pantalla de debajo se acerca a la vez que se abre el agujero. Solo si
    // mide lo que la ventana: escalar una página larga movería lo que va fijo
    const app = document.querySelector("main");
    if (app && Math.abs(app.getBoundingClientRect().height - window.innerHeight) < 2)
      app.animate([{ transform: "scale(1.12)" }, { transform: "scale(1)" }], {
        duration: OPEN * 1000 + 350,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        delay: 120,
        fill: "backwards",
      });
    const run = animate(hole, [4, Math.hypot(window.innerWidth, window.innerHeight)], {
      duration: OPEN,
      ease: THROUGH,
      onComplete: () => end.current(),
    });
    return () => run.stop();
  }, [opening, still, hole]);

  // de donde se ha recogido el montón: la mitad del dibujo, o la franja del teléfono
  const wide = typeof window !== "undefined" && window.innerWidth >= 1024;
  const from = wide ? { x: "25vw", y: "8vh" } : { x: 0, y: "-22vh" };

  return (
    <motion.div
      className="absolute inset-0 z-20"
      onClick={() => setOpening(true)}
      animate={{ opacity: opening && still ? 0 : 1 }}
      transition={{ duration: 0.25 }}
    >
      {/* el centro del disco es el del agujero: --eye, en la capa entera */}
      <div className="absolute left-1/2 top-[var(--eye)] h-[min(66vw,44dvh)] w-[min(66vw,44dvh)] -translate-x-1/2 -translate-y-1/2">
        <motion.div
          className="h-full w-full will-change-transform"
          initial={still ? { opacity: 0 } : { ...from, scale: 0.16, opacity: 0 }}
          animate={
            opening && !still
              ? { x: 0, y: 0, scale: 9, opacity: 1, transition: { duration: OPEN, ease: THROUGH } }
              : { x: 0, y: 0, scale: 1, opacity: 1 }
          }
          transition={
            still
              ? { duration: 0.2 }
              : { type: "spring", duration: 1, bounce: 0.16, delay: 0.36, opacity: { delay: 0.36, duration: 0.08 } }
          }
        >
          <YouDisc who={who} />
        </motion.div>

        <motion.svg
          viewBox="0 0 100 100"
          fill="none"
          aria-hidden
          className="absolute -inset-[7%] -rotate-90"
          animate={{ opacity: opening ? 0 : 1 }}
          transition={{ duration: 0.15 }}
        >
          <motion.circle
            cx="50"
            cy="50"
            r="49"
            stroke="var(--paper)"
            strokeWidth="0.45"
            strokeLinecap="round"
            initial={{ pathLength: still ? 1 : 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.75, ease: [0.6, 0, 0.2, 1], delay: 0.6, opacity: { delay: 0.6, duration: 0.05 } }}
          />
        </motion.svg>
        <motion.span
          aria-hidden
          className="absolute -bottom-[7%] left-1/2 -ml-[22px] -mb-[22px] flex h-11 w-11 items-center justify-center rounded-full bg-paper text-ink shadow-[0_10px_30px_rgba(0,0,0,0.4)]"
          initial={{ scale: still ? 1 : 0.4, opacity: 0 }}
          animate={opening ? { scale: 0.8, opacity: 0 } : { scale: 1, opacity: 1 }}
          transition={
            opening
              ? { duration: 0.15 }
              : { type: "spring", duration: 0.5, bounce: 0.35, delay: still ? 0 : 1.2, opacity: { delay: still ? 0 : 1.2, duration: 0.1 } }
          }
        >
          <svg width="20" height="20" viewBox="0 0 14 14" fill="none">
            <motion.path
              d="M3 7.4 L5.9 10.2 L11 4.4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: still ? 1 : 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.3, delay: 1.35, ease: "easeOut" }}
            />
          </svg>
        </motion.span>
      </div>

      <motion.div
        role="status"
        className="absolute inset-x-6 top-[calc(var(--eye)+min(33vw,22dvh)+5rem)] text-center"
        initial={{ opacity: 0, y: still ? 0 : 14, filter: still ? "none" : "blur(6px)" }}
        animate={opening ? { opacity: 0, y: 0, filter: "none" } : { opacity: 1, y: 0, filter: still ? "none" : "blur(0px)" }}
        transition={opening ? { duration: 0.18 } : { duration: 0.6, ease: OUT, delay: still ? 0 : 1.3 }}
      >
        <p className="text-balance text-display font-medium text-paper">{title}</p>
        <p className="mt-2 text-body text-content-secondary">{note}</p>
      </motion.div>
    </motion.div>
  );
}
