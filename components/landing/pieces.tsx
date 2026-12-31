"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { Instrument_Serif } from "next/font/google";
import RetryImg from "@/components/ui/RetryImg";
import { RECORDS, src, type RecordId } from "./sample";

/** Lo que comparten las secciones de la portada: la palabra en cursiva, el
 *  visto, la lectura de un código y el arranque de cada escena. */

const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: "italic", display: "swap", preload: false });

export const cover = (id: RecordId) => src(RECORDS[id].cover);
export const at = (i: number) => ({ "--i": i }) as React.CSSProperties;

/** la palabra que importa de una frase */
export function Em({ children }: { children: ReactNode }) {
  return <em className={`land-em ${serif.className}`}>{children}</em>;
}

export function Tick() {
  return (
    <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden className="shrink-0">
      <path d="M2.5 7.4 L5.6 10.5 L11.5 3.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** el ancho de cada barra y del hueco que la sigue */
const BARS = [2, 1, 1, 2, 3, 1, 1, 3, 2, 1, 1, 1, 4, 2, 1, 1, 2, 3, 1, 2, 1, 1, 3, 1, 2, 2, 1, 4, 1, 1, 2, 1, 1, 3, 2, 1, 3, 1, 1];

/** un código de barras que se lee y deja su portada; `children` va detrás */
export function Scan({ id, children }: { id: RecordId; children?: ReactNode }) {
  return (
    <span className="scan-art">
      {children}
      <span className="scan-code">
        {BARS.map((w, i) => (
          <i key={i} style={{ flexGrow: w }} data-gap={i % 2 ? "" : undefined} />
        ))}
      </span>
      <span className="scan-wipe">
        <span>
          <RetryImg src={cover(id)} alt="" className="aspect-square w-full object-cover" />
        </span>
      </span>
      <span className="scan-line">
        <i />
      </span>
    </span>
  );
}

/**
 * La escena espera en su primer fotograma (`data-wait`) y corre una vez al
 * verse (`data-on`). Sin JS se queda en el último, que es el terminado.
 */
export function usePlay<T extends HTMLElement>(threshold = 0.5) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.setAttribute("data-wait", "");
    const io = new IntersectionObserver(
      ([en]) => {
        if (!en.isIntersecting) return;
        io.disconnect();
        el.removeAttribute("data-wait");
        el.setAttribute("data-on", "");
      },
      { threshold },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return ref;
}
