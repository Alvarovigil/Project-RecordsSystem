"use client";

import { useEffect, useRef } from "react";
import RetryImg from "@/components/ui/RetryImg";
import Chapter from "./Chapter";
import { RECORDS, THREAD, src } from "./sample";
import { StageAdd, StageDiscover, StageShare, StageSort } from "./Stages";
import useSteps from "./useSteps";

/**
 * 03 · Cómo funciona: cuatro pasos con el mismo disco.
 *
 * Con sitio, la escena se queda fija y el scroll la pasa en horizontal; en un
 * teléfono es una fila que se pasa con el dedo; con el movimiento reducido,
 * los cuatro uno debajo de otro, terminados. El disco va por encima de todos y
 * salta de un dibujo al siguiente: ver useSteps.
 */
const STEPS = [
  { word: "Añade", id: "colecciona", text: "Escanea el código de barras o búscalo por título. El disco cae en tu colección.", Stage: StageAdd },
  { word: "Ordena", id: undefined, text: "Un rack es una selección de discos tuyos, con su nombre. Haz los que quieras.", Stage: StageSort },
  { word: "Comparte", id: "comparte", text: "Tu colección, un rack o tu lista de deseos. Cada uno tiene su enlace.", Stage: StageShare },
  { word: "Descubre", id: undefined, text: "Mira en qué otros racks está un disco y qué tiene al lado. Sigue a quien te guste.", Stage: StageDiscover },
];

export default function Steps() {
  const section = useRef<HTMLElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const disc = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLElement>(null);
  const { active, still, finish, jump } = useSteps({ section, pin, view, track, disc, bar }, STEPS.length);

  // el índice de la cabecera lleva a un paso concreto: la página baja sola y
  // en el teléfono hay que pasar además la fila
  useEffect(() => {
    const go = (hash: string) => {
      const k = STEPS.findIndex((s) => s.id && `#${s.id}` === hash);
      if (k >= 0 && view.current && view.current.scrollWidth > view.current.clientWidth + 1) jump(k);
    };
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.("a[href^='#']");
      if (a) go(a.getAttribute("href")!);
    };
    go(window.location.hash);
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [jump]);

  return (
    <section
      ref={section}
      data-land-light
      aria-labelledby="como-funciona"
      className="steps relative z-[2] mx-[var(--land-frame)] rounded-section bg-paper text-ink"
    >
      {STEPS.map((s, k) => s.id && <span key={s.id} id={s.id} aria-hidden className="steps-anchor" style={{ "--k": k } as React.CSSProperties} />)}

      <div ref={pin} className="steps-pin">
        <div className="land-pad">
          <Chapter id="como-funciona" n="03" name="Cómo funciona">
            Cuatro pasos, con el mismo disco.
          </Chapter>
        </div>

        <div ref={view} className="steps-view">
          <div ref={track} className="steps-track">
            {STEPS.map(({ word, text, Stage }, k) => (
              <article key={word} data-step={k} aria-labelledby={`paso-${k}`} className="steps-panel">
                <div className="steps-stage">
                  <Stage live={still === k || still === -2} finish={() => finish(k)} />
                </div>
                <h3 id={`paso-${k}`} className="steps-word">
                  {word}
                </h3>
                <p className="steps-text">{text}</p>
              </article>
            ))}
            <span ref={disc} aria-hidden className="steps-disc">
              <RetryImg src={src(RECORDS[THREAD].cover)} alt="" className="h-full w-full object-cover" />
            </span>
          </div>
        </div>

        <nav ref={bar} aria-label="Los cuatro pasos" className="steps-bar">
          {STEPS.map(({ word }, k) => (
            <button
              key={word}
              type="button"
              onClick={() => jump(k)}
              aria-current={active === k ? "step" : undefined}
              className="steps-tab"
              style={{ "--k": k } as React.CSSProperties}
            >
              {word}
            </button>
          ))}
        </nav>
      </div>
    </section>
  );
}
