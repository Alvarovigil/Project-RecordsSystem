"use client";

import { useEffect, useState } from "react";

/** a CSS length down the window (`calc(100% - 40px)`, `var(--land-head)`), in px */
export function windowY(at: string) {
  const probe = document.createElement("div");
  probe.style.cssText = `position:fixed;left:0;top:${at};height:0;width:0`;
  document.body.appendChild(probe);
  const y = Math.round(probe.getBoundingClientRect().top);
  probe.remove();
  return y;
}

/**
 * Whether a light sheet (`[data-land-light]`) is under a line across the
 * window, `at` from its top — any CSS length, e.g. `calc(100% - 40px)`
 * (108's `is-light`). An observer on a one-pixel band, not a scroll listener;
 * built again when the window changes height (a phone's toolbar folding away
 * moves a line measured from the bottom).
 */
export default function useOverLight(at: string) {
  const [light, setLight] = useState(false);
  useEffect(() => {
    let io: IntersectionObserver | null = null;
    let height = 0;
    const build = () => {
      if (window.innerHeight === height) return;
      height = window.innerHeight;
      io?.disconnect();
      const y = windowY(at);
      const over = new Set<Element>();
      io = new IntersectionObserver(
        (entries) => {
          for (const en of entries) {
            if (en.isIntersecting) over.add(en.target);
            else over.delete(en.target);
          }
          setLight(over.size > 0);
        },
        { rootMargin: `-${y}px 0px -${Math.max(0, height - y - 1)}px 0px` },
      );
      const watch = io;
      document.querySelectorAll("[data-land-light]").forEach((el) => watch.observe(el));
    };
    build();
    window.addEventListener("resize", build);
    return () => {
      window.removeEventListener("resize", build);
      io?.disconnect();
    };
  }, [at]);
  return light;
}
