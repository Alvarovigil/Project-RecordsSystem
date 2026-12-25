"use client";

import { useEffect, useRef, useState } from "react";

/** Whether an element is on screen right now (by at least a sliver). */
function inView(el: Element) {
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < window.innerHeight && r.width > 0;
}

/**
 * Whether a block has been reached.
 *
 * One observer per block, disconnected on the first hit: a section that
 * re-animates every time it scrolls past reads as a page that can't sit still.
 * What is already on screen when it mounts — a scroll the browser restored on
 * Back — is shown at once, with no transition: the reader was already there.
 */
function useArrival<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [shown, setShown] = useState(false);
  const [instant, setInstant] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || inView(el)) {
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

  return { ref, state: `${shown ? "is-in" : ""} ${instant ? "is-instant" : ""}`, instant };
}

/** A block that rises 48px into place over a second (108's values). `delay` in ms. */
export default function Reveal({
  children,
  delay = 0,
  className = "",
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  const { ref, state, instant } = useArrival<HTMLDivElement>();
  return (
    <div
      ref={ref}
      style={instant ? undefined : { transitionDelay: `${delay}ms` }}
      className={`reveal ${state} ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * A title whose lines rise out of their own masks, 80ms apart. The lines are
 * set by hand (each one a phrase), so nothing is measured or split at runtime
 * and the title has its full height from the first paint.
 */
export function RevealLines({
  as: Tag = "h2",
  lines,
  id,
  className = "",
}: {
  as?: "h2" | "h3" | "div";
  /** `as` on a line: that one alone is a heading, not the whole block */
  lines: { text: React.ReactNode; className?: string; as?: "h1" }[];
  id?: string;
  className?: string;
}) {
  const { ref, state, instant } = useArrival<HTMLHeadingElement & HTMLDivElement>();
  return (
    <Tag ref={ref} id={id} className={`${state} ${className}`}>
      {lines.map((l, i) => {
        const Line = l.as ?? "span";
        return (
          <Line key={i} className={`land-line ${l.className ?? ""}`}>
            <span style={instant ? undefined : { transitionDelay: `${i * 80}ms` }}>{l.text}</span>
          </Line>
        );
      })}
    </Tag>
  );
}
