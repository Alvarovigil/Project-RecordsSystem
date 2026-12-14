"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView } from "framer-motion";

/**
 * A phrase that turns over like an odometer, every 1.75s (108's intro).
 *
 * Every phrase is stacked in the same grid cell, invisible, so the box is
 * already the size of the longest one: the line never changes width and
 * nothing around it moves. Only the visible one is animated, in and out of
 * the cell's mask. It runs while on screen and with the tab in front; under
 * reduced motion the first phrase stays.
 */
export default function RotatingWords({ words, className = "" }: { words: string[]; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { amount: 0.5 });
  const [i, setI] = useState(0);

  useEffect(() => {
    if (!seen || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setI((n) => (n + 1) % words.length);
    }, 1750);
    return () => window.clearInterval(id);
  }, [seen, words.length]);

  return (
    <span ref={ref} className={`relative inline-grid overflow-hidden align-top ${className}`}>
      {words.map((w) => (
        <span key={w} aria-hidden className="invisible col-start-1 row-start-1">
          {w}
        </span>
      ))}
      <span className="sr-only">{words[0]}</span>
      <AnimatePresence initial={false}>
        <motion.span
          key={words[i]}
          aria-hidden
          className="col-start-1 row-start-1 self-center"
          initial={{ y: "130%" }}
          animate={{ y: "0%" }}
          exit={{ y: "-130%" }}
          transition={{ duration: 0.7, ease: [0.65, 0, 0.35, 1] }}
        >
          {words[i]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
