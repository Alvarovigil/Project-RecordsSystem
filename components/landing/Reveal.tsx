"use client";

import { useEffect, useRef, useState } from "react";

/** Whether an element is on screen right now (by at least a sliver). */
export function inView(el: Element) {
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < window.innerHeight && r.width > 0;
}

/**
 * Content that arrives as you reach it.
 *
 * One observer per block, disconnected on the first hit: a section that
 * re-animates every time it scrolls past reads as a page that can't sit still.
 *
 * What is already on screen when it mounts — a scroll the browser restored
 * on Back — is shown at once, with no transition: it was never "reached",
 * the reader was already standing in front of it.
 */
export default function Reveal({
  children,
  delay = 0,
  className = "",
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  const [instant, setInstant] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(true);
      return;
    }
    if (inView(el)) {
      setInstant(true);
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setShown(true);
        io.disconnect();
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={instant ? undefined : { transitionDelay: `${delay}ms` }}
      className={`reveal ${shown ? "is-in" : ""} ${instant ? "is-instant" : ""} ${className}`}
    >
      {children}
    </div>
  );
}
