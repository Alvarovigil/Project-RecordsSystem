"use client";

import Image from "next/image";
import { COVERS, src, useOnScreen } from "./Device";

/**
 * The shelf that never stops (M2): the only honest stand-in for a row of
 * client logos we do not have — the records themselves.
 *
 * A CSS animation over two copies of the row, translated half its width, so
 * it loops without a seam (each cover carries its gap as padding, not as
 * `gap`, or the half would be off by half a gap). It pauses under the pointer
 * and whenever it is off screen. Under reduced motion it does not move at
 * all: it becomes a row you scroll by hand, and the copy goes.
 *
 * One row of 112 on a phone; two of 168 from a tablet up, running opposite ways.
 * Decoration only: hidden from assistive tech, `alt=""`.
 */
const ALL = Object.values(COVERS);

/**
 * Each half of a track has to be wider than any window (2560px or more), or
 * a gap opens at the right edge on every lap. So each copy repeats its row:
 * on a phone, all fourteen twice (28 × 124px); on a desktop, seven three times
 * per row (21 × 180px). `--marquee-d` keeps the speed where it was.
 */
const TRACKS = [
  { covers: ALL, repeat: 2, className: "md:hidden", reverse: false },
  { covers: ALL.slice(0, 7), repeat: 3, className: "hidden md:block", reverse: false },
  { covers: ALL.slice(7), repeat: 3, className: "hidden md:block", reverse: true },
];

export default function CoverMarquee() {
  const { ref, live } = useOnScreen<HTMLDivElement>();
  return (
    <div ref={ref} aria-hidden className="space-y-3">
      {TRACKS.map((t, r) => {
        const once = Array.from({ length: t.repeat }, () => t.covers).flat();
        return (
          <div key={r} className={`cover-marquee land-rail ${live ? "" : "is-paused"} ${t.className}`}>
            <div
              className={`cover-marquee-track flex w-max motion-reduce:pl-[var(--land-pad)] ${t.reverse ? "is-reverse" : ""}`}
            >
              {[0, 1].map((copy) =>
                once.map((c, i) => (
                  <span
                    key={`${copy}-${i}`}
                    // under reduced motion the row is scrolled by hand: one pass, no repeats
                    className={`shrink-0 snap-start pr-3 ${copy === 1 || i >= t.covers.length ? "motion-reduce:hidden" : ""}`}
                  >
                    <Image
                      src={src(c)}
                      alt=""
                      width={168}
                      height={168}
                      sizes="(min-width: 768px) 168px, 112px"
                      loading="lazy"
                      className="h-[var(--marquee-cover)] w-[var(--marquee-cover)] rounded-[3px] object-cover"
                    />
                  </span>
                )),
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
