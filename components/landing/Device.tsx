"use client";

import { useEffect, useRef } from "react";

/**
 * The app, running, on the page that is selling it.
 *
 * **Built at real size and then scaled.** Everything inside a `Screen` is laid
 * out at 390×844 in the app's own classes and numbers — the 54px tab bar with
 * its four labelled destinations, the 48px glass pucks, the grid's real
 * `gap-x-4 gap-y-7`, the scanner's viewfinder and tray card. One transform
 * fits it to whatever frame it is shown in. Inventing smaller values that
 * "look about right" is how a landing ends up showing an app nobody wrote.
 */

const SCREEN_W = 390;
const SCREEN_H = 844;

export const COVERS = {
  lux: "rosalia-lux-35578378",
  currents: "tame-impala-currents-7252111",
  demon: "gorillaz-demon-days-36145336",
  zeppelin: "led-zeppelin-led-zeppelin-iv-1015465",
  rumours: "fleetwood-mac-rumours-526351",
  pulp: "various-pulp-fiction-music-from-the-motion-picture-376354",
  vandalist: "noga-erez-the-vandalist-31803860",
  etta: "etta-james-at-last-5466884",
  sunday: "cypress-hill-black-sunday-12387973",
  billie: "billie-eilish-hit-me-hard-and-soft-34773263",
  dune: "hans-zimmer-dune-part-two-original-motion-picture-soundtrack-29970571",
  estopa: "estopa-estopa-9267144",
  motomami: "rosalia-motomami-23206178",
  arms: "dire-straits-brothers-in-arms-2462721",
};
export const src = (slug: string) => `/covers/${slug}.jpg`;

/**
 * A screen of the app without the phone around it, fitted to the width of
 * its frame. The frame keeps the screen's proportion (`aspect-ratio`), so its
 * size is known before anything loads; the scale is the only thing measured,
 * and it is a transform — nothing around it moves.
 */
export function Screen({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    const content = inner.current;
    if (!el || !content) return;
    const fit = () => {
      content.style.transform = `scale(${el.clientWidth / SCREEN_W})`;
      content.style.opacity = "1";
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div
      ref={box}
      aria-hidden
      className={`relative select-none overflow-hidden bg-surface ${className}`}
      style={{ aspectRatio: `${SCREEN_W} / ${SCREEN_H}` }}
    >
      <div
        ref={inner}
        className="absolute left-0 top-0 origin-top-left opacity-0"
        style={{ width: SCREEN_W, height: SCREEN_H }}
      >
        {children}
      </div>
    </div>
  );
}

export const EASE = [0.16, 1, 0.3, 1] as const;
