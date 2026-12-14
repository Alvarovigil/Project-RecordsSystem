"use client";

import Image from "next/image";
import { src } from "./Device";
import useDragMarquee from "./useDragMarquee";

/**
 * R2 · a strip of sleeves, where 108 has its row of client logos — the only
 * honest stand-in for logos we do not have is the records themselves.
 *
 * One row you can throw (see useDragMarquee). Each copy is wider than any
 * window, so the wrap never shows. Decoration: hidden from assistive tech.
 */
const STRIP = [
  "fleetwood-mac-rumours-526351",
  "rosalia-motomami-23206178",
  "tame-impala-currents-7252111",
  "etta-james-at-last-5466884",
  "gorillaz-demon-days-36145336",
  "dire-straits-brothers-in-arms-2462721",
  "noga-erez-the-vandalist-31803860",
  "led-zeppelin-led-zeppelin-iv-1015465",
  "billie-eilish-hit-me-hard-and-soft-34773263",
  "cypress-hill-black-sunday-12387973",
  "eagles-hotel-california-1571555",
  "estopa-estopa-9267144",
  "various-pulp-fiction-music-from-the-motion-picture-376354",
  "rosalia-el-mal-querer-12746598",
  "hans-zimmer-dune-part-two-original-motion-picture-soundtrack-29970571",
  "elton-john-diamonds-13731060",
  "rosalia-lux-35578378",
  "ariana-grande-thank-u-next-14567209",
  "cypress-hill-beats-from-the-bong-12874546",
  "various-guardians-of-the-galaxy-awesome-mix-vol-1-6149924",
  "maurice-jarre-original-soundtrack-recording-lawrence-of-arabia-18754147",
  "billie-eilish-happier-than-ever-19673725",
  "bad-bunny-debi-tirar-mas-fotos-35474179",
  "vanilla-ice-to-the-extreme-2720530",
];

export default function CoverMarquee() {
  const { box, track } = useDragMarquee<HTMLDivElement, HTMLDivElement>();
  return (
    <section aria-label="Algunas portadas de la colección de ejemplo" className="pb-[var(--land-s-md)]">
      <p className="mono text-center text-sub uppercase tracking-[0.04em] text-[var(--land-muted)]">
        Algunas portadas de la colección de ejemplo
      </p>
      <div ref={box} aria-hidden className="land-strip mt-6 select-none md:mt-8">
        <div ref={track} className="flex w-max will-change-transform">
          {[0, 1].map((copy) =>
            STRIP.map((c) => (
              <span key={`${copy}-${c}`} className="shrink-0 px-2 md:px-3">
                <Image
                  src={src(c)}
                  alt=""
                  width={96}
                  height={96}
                  sizes="96px"
                  loading="lazy"
                  draggable={false}
                  className="pointer-events-none h-[var(--marquee-cover)] w-[var(--marquee-cover)] rounded-sleeve object-cover"
                />
              </span>
            )),
          )}
        </div>
      </div>
    </section>
  );
}
