"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import Link from "next/link";
import RetryImg from "@/components/ui/RetryImg";
import type { HouseRack } from "@/lib/house-racks";
import Chapter from "./Chapter";

/**
 * 05 · La comunidad: una frase enorme que se reescribe sola, con el rack del que
 * habla en medio. Cada uno cae encima del anterior.
 *
 * Nada es de muestra: son los racks públicos de Rackr Club, con sus portadas y
 * su enlace (lib/house-racks). Sin ellos, el capítulo no sale.
 *
 * Avanza solo mientras se ve. Se para con su botón; con el movimiento reducido
 * no avanza hasta que se le pide.
 */
/** los que se ven en el montón */
const PILE = 5;
const TILT = [-7, 5, -2, 9, -10, 3, 7, -5];
const EVERY = 2600;

export default function Community({ racks }: { racks: HouseRack[] }) {
  const ref = useRef<HTMLDivElement>(null);
  // empieza con el montón ya hecho, y con el primero encima
  const [step, setStep] = useState(racks.length * PILE);
  const [playing, setPlaying] = useState(true);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false);
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !seen || racks.length < 2) return;
    const t = setInterval(() => setStep((s) => s + 1), EVERY);
    return () => clearInterval(t);
  }, [playing, seen, racks.length]);

  if (!racks.length) return null;
  const at = (s: number) => racks[s % racks.length];
  const now = at(step);
  const move = (by: number) => {
    setPlaying(false);
    setStep((s) => s + by);
  };

  return (
    <section aria-labelledby="comunidad" className="land-pad pb-[var(--land-s-sm)] pt-[var(--land-s-lg)]">
      <Chapter id="comunidad" n="05" name="La comunidad">
        Racks para descubrir discos. Se abren enteros, sin cuenta.
      </Chapter>

      <div ref={ref} className="com">
        <div className="com-line">
          <div className="com-who">
            <p className="com-big">Rackr Club</p>
            <p className="com-small">ha publicado</p>
          </div>
          <Link href={now.href} aria-label={`Ver «${now.title}»`} className="com-pile">
            {Array.from({ length: PILE + 1 }, (_, i) => step - PILE + i).map((s) => (
              <Sleeve key={s} step={s} depth={step - s} covers={at(s).covers} />
            ))}
          </Link>
          <div className="com-what">
            <p className="sr-only" aria-live={playing ? "off" : "polite"}>
              {`${now.title}, ${now.count} discos`}
            </p>
            <div aria-hidden>
              <Slot step={step} className="com-big" of={(s) => at(s).title} />
              <Slot step={step} className="com-small" of={(s) => `${at(s).count} discos`} />
            </div>
          </div>
        </div>

        <div className="com-bar">
          <button type="button" onClick={() => move(racks.length - 1)} aria-label="El rack anterior" className="com-step">
            <Arrow back />
          </button>
          <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pausar" : "Reanudar"} className="com-step">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden>
              {playing ? <path d="M2.5 1.5h2.2v9H2.5zM7.3 1.5h2.2v9H7.3z" /> : <path d="M3 1.2v9.6L10.6 6z" />}
            </svg>
          </button>
          <button type="button" onClick={() => move(1)} aria-label="El rack siguiente" className="com-step">
            <Arrow />
          </button>
          <Link href={now.href} className="pressable com-go">
            Ver el rack
          </Link>
        </div>
      </div>
    </section>
  );
}

function Arrow({ back }: { back?: boolean }) {
  return (
    <svg width="17" height="10" viewBox="0 0 17 10" fill="none" aria-hidden className={back ? "rotate-180" : ""}>
      <path d="M0.5 5 H15.5 M11.8 1.3 L15.5 5 L11.8 8.7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** un hueco de la frase: lo de antes sale por arriba y lo nuevo entra por debajo */
function Slot({ step, className, of }: { step: number; className: string; of: (s: number) => ReactNode }) {
  const [was, setWas] = useState({ step, from: step });
  if (was.step !== step) setWas({ step, from: was.step });
  const next = of(step);
  const prev = of(was.step === step ? was.from : was.step);
  const same = next === prev;
  return (
    <span className={`com-slot ${className}`}>
      {!same && (
        <span key={`${step}-out`} className="com-out">
          {prev}
        </span>
      )}
      <span key={same ? "same" : step} className={same ? "" : "com-in"}>
        {next}
      </span>
    </span>
  );
}

function Sleeve({ step, depth, covers }: { step: number; depth: number; covers: string[] }) {
  return (
    <span aria-hidden className="com-sleeve" data-gone={depth >= PILE || undefined} style={{ "--r": `${TILT[step % TILT.length]}deg`, "--d": depth, zIndex: step } as React.CSSProperties}>
      <span className="grid-cols-2">
        {covers.map((c) => (
          <RetryImg key={c} src={c} alt="" loading="lazy" className="aspect-square w-full object-cover" />
        ))}
      </span>
    </span>
  );
}
