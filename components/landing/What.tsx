"use client";

import { useEffect, useRef, useState } from "react";
import Image, { type StaticImageData } from "next/image";
import RetryImg from "@/components/ui/RetryImg";
import arms from "@/public/landing/movida-arms.webp";
import currents from "@/public/landing/movida-currents.webp";
import etta from "@/public/landing/movida-etta.webp";
import hotel from "@/public/landing/movida-hotel.webp";
import lux from "@/public/landing/movida-lux.webp";
import querer from "@/public/landing/movida-querer.webp";
import rumours from "@/public/landing/movida-rumours.webp";
import Chapter, { Example } from "./Chapter";
import { Em, cover } from "./pieces";
import { RevealLines } from "./Reveal";
import { RECORDS, type RecordId } from "./sample";

/**
 * 01 · Qué es: la frase, y una fila de fundas donde solo una está enfocada.
 *
 * Al enfocar un disco se dice quién lo tiene: tú, tu gente o los dos, que es
 * lo que cuenta la frase. El fondo es su misma portada, movida. Pasa sola
 * mientras se ve y nadie la toca; en cuanto se toca, se queda quieta.
 */
const ROW: { id: RecordId; bg: StaticImageData; who: string }[] = [
  { id: "rumours", bg: rumours, who: "Lo tienes tú y @martalp" },
  { id: "etta", bg: etta, who: "Lo tienes tú" },
  { id: "lux", bg: lux, who: "Lo tiene @teovidal" },
  { id: "currents", bg: currents, who: "Lo tienen @nico33 e @inesdub" },
  { id: "querer", bg: querer, who: "Lo tienes tú y @teovidal" },
  { id: "arms", bg: arms, who: "Lo tiene @martalp" },
  { id: "hotel", bg: hotel, who: "Lo tienes tú y @nico33" },
];
const N = ROW.length;
/** a cuántos sitios está del enfocado, por el camino corto: de -3 a 3 */
const away = (i: number, on: number) => ((i - on + N + 3) % N) - 3;

export default function What() {
  const box = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(0);
  const [seen, setSeen] = useState(false);
  const [touched, setTouched] = useState(false);
  const swipe = useRef<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(([en]) => setSeen(en.isIntersecting), { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!seen || touched) return;
    const t = window.setInterval(() => setOn((v) => (v + 1) % N), 3600);
    return () => window.clearInterval(t);
  }, [seen, touched]);

  const go = (i: number) => {
    setTouched(true);
    setOn((i + N) % N);
  };

  return (
    <section id="el-club" aria-labelledby="que-es" className="land-pad pb-[var(--land-s-md)] pt-[var(--land-head)]">
      <Chapter id="que-es" n="01" name="Qué es" />
      <RevealLines
        as="div"
        className="text-land-ask mt-14 text-center md:mt-20"
        lines={[
          {
            as: "h1",
            text: (
              <>
                La estantería de tus vinilos,{" "}
                <span className="block">
                  abierta a tu <Em>gente</Em>.
                </span>
              </>
            ),
          },
        ]}
      />

      <div
        ref={box}
        className="foc mt-14 md:mt-20"
        onPointerEnter={(e) => e.pointerType === "mouse" && setTouched(true)}
        onTouchStart={(e) => (swipe.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          const d = e.changedTouches[0].clientX - (swipe.current ?? 0);
          swipe.current = null;
          if (Math.abs(d) > 36) go(on + (d < 0 ? 1 : -1));
        }}
      >
        {ROW.map((r, i) => (
          <Image key={r.id} src={r.bg} alt="" fill sizes="100vw" className="foc-bg" data-on={i === on || undefined} />
        ))}
        <span aria-hidden className="film" />
        <div role="group" aria-label="Discos de ejemplo" className="foc-row">
          {ROW.map((r, i) => {
            const d = away(i, on);
            return (
              <button
                key={r.id}
                type="button"
                aria-pressed={d === 0}
                aria-label={`${RECORDS[r.id].title}, de ${RECORDS[r.id].artist}`}
                tabIndex={Math.abs(d) > 2 ? -1 : undefined}
                onClick={() => go(i)}
                onFocus={(e) => e.currentTarget.matches(":focus-visible") && go(i)}
                className="foc-item"
                style={{ "--d": d, "--a": Math.abs(d), "--s": Math.sign(d), zIndex: 5 - Math.abs(d) } as React.CSSProperties}
              >
                <RetryImg src={cover(r.id)} alt="" className="foc-soft" />
                <RetryImg src={cover(r.id)} alt="" className="foc-sharp" />
              </button>
            );
          })}
        </div>
        <div className="foc-say">
          {ROW.map((r, i) => (
            <div key={r.id} aria-hidden={i !== on} data-on={i === on || undefined}>
              <p className="text-[17px] font-medium leading-tight">{RECORDS[r.id].title}</p>
              <p className="mt-1 text-body text-paper/60">{RECORDS[r.id].artist}</p>
              <p className="tri-glass foc-who">{r.who}</p>
            </div>
          ))}
        </div>
        <Example className="tri-tag" />
      </div>
    </section>
  );
}
