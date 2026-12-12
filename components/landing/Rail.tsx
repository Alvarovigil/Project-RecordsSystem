"use client";

import { Children, useEffect, useRef, useState } from "react";
import { inView } from "./Reveal";

/**
 * Cards you swipe on a phone (and on a tablet held upright) and see side by
 * side on a desktop.
 *
 * Native scroll-snap, the next card showing at the edge so it is obvious
 * there is more, and a counter under it — `1 / 3` is legible at arm's length
 * and asks nothing of the finger, which a row of dots does. No arrows: a
 * phone has a thumb.
 *
 * `from` is where it stops being a rail: `lg` by default (three columns only
 * fit from 1024), `md` for small cards that already fit three across on a
 * tablet. The page itself never scrolls sideways: the rail bleeds to the edges
 * with a negative margin equal to the container's padding and gives it back
 * as scroll padding.
 *
 * Keyboard: a card that takes focus is scrolled into view and the counter
 * follows. A rail with nothing focusable inside (`focusable`) is itself a
 * named region in the tab order, so it can be scrolled with the arrows in
 * every browser, not only the ones that make scrollers focusable.
 */
export default function Rail({
  children,
  label,
  cardClassName,
  stagger,
  from = "lg",
  focusable = false,
  gridClassName = "",
}: {
  children: React.ReactNode;
  label: string;
  /** width of each card while it is a rail, e.g. `w-[82vw] max-w-[340px]` */
  cardClassName: string;
  /**
   * Arrive card by card, this many ms apart (the `Reveal` motion).
   *
   * Observed on the rail, not on each card: a card waiting off to the side of
   * a scroller never intersects the window, so with a Reveal of its own the
   * one peeking at the edge would stay invisible until it was swiped to.
   */
  stagger?: number;
  from?: "md" | "lg";
  focusable?: boolean;
  /** extra classes for the grid once it is one (e.g. a single column at lg) */
  gridClassName?: string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const items = Children.toArray(children);
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState(stagger === undefined);
  const [instant, setInstant] = useState(false);

  useEffect(() => {
    const el = scroller.current;
    if (!el || shown) return;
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
  }, [shown]);

  useEffect(() => {
    const el = scroller.current;
    const ul = list.current;
    if (!el || !ul) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const first = ul.firstElementChild as HTMLElement | null;
      if (!first) return;
      const step = first.offsetWidth + parseFloat(getComputedStyle(ul).columnGap || "0");
      // the last card cannot reach the start edge: at the end of the rail it is the one in view
      const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
      setAt(end ? items.length - 1 : Math.round(el.scrollLeft / step));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [items.length]);

  const rail =
    from === "md"
      ? "md:mx-0 md:overflow-visible md:px-0"
      : "lg:mx-0 lg:overflow-visible lg:px-0";
  const grid =
    from === "md" ? "md:grid md:grid-cols-3 md:gap-6" : "lg:grid lg:grid-cols-3 lg:gap-6";
  const freeWidth = from === "md" ? "md:w-auto md:max-w-none" : "lg:w-auto lg:max-w-none";

  return (
    <div>
      <div
        ref={scroller}
        {...(focusable ? { role: "region", tabIndex: 0, "aria-label": label } : {})}
        className={`land-rail -mx-[var(--land-pad)] snap-x snap-mandatory overflow-x-auto px-[var(--land-pad)] ${rail}`}
      >
        <ul
          ref={list}
          aria-label={focusable ? undefined : label}
          className={`flex gap-3 ${grid} ${gridClassName}`}
        >
          {items.map((child, i) => (
            <li
              key={i}
              onFocus={(e) => {
                // the whole card into view, and the counter with it
                e.currentTarget.scrollIntoView({ inline: "nearest", block: "nearest" });
                setAt(i);
              }}
              style={stagger !== undefined && !instant ? { transitionDelay: `${i * stagger}ms` } : undefined}
              className={`shrink-0 snap-start ${freeWidth} ${cardClassName} ${
                stagger !== undefined ? `reveal ${shown ? "is-in" : ""} ${instant ? "is-instant" : ""}` : ""
              }`}
            >
              {child}
            </li>
          ))}
        </ul>
      </div>
      <p
        aria-hidden
        className={`mono mt-4 text-sub tabular-nums text-paper/70 ${from === "md" ? "md:hidden" : "lg:hidden"}`}
      >
        {at + 1} / {items.length}
      </p>
    </div>
  );
}
