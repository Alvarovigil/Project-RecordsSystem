"use client";

import { useEffect, useRef } from "react";

const POINTS = 72;
const WIDTH = 96;
const HEIGHT = 24;
const MIDDLE = HEIGHT / 2;
/** de lo que se oye en una sala callada a la música a buen volumen, en dB */
const FAINT = -72;
const LOUD = -18;

/** La onda de verdad de lo que oye el micro: se mueve también en silencio, un poco. */
export default function Wave({ trace, bright }: { trace: (out: Float32Array<ArrayBuffer>) => void; bright: boolean }) {
  const line = useRef<SVGPathElement>(null);
  useEffect(() => {
    const wave = new Float32Array(1024);
    let size = 0;
    const draw = () => {
      trace(wave);
      let peak = 0;
      for (const v of wave) peak = Math.max(peak, Math.abs(v));
      const loud = Math.max(0, Math.min(1, (20 * Math.log10(peak + 1e-9) - FAINT) / (LOUD - FAINT)));
      size += (loud - size) * 0.35;
      let d = "";
      for (let i = 0; i < POINTS; i++) {
        const x = i / (POINTS - 1);
        const v = peak ? wave[Math.floor(x * (wave.length - 1))] / peak : 0;
        // las puntas, quietas
        d += `${i ? "L" : "M"}${(x * WIDTH).toFixed(1)} ${(MIDDLE - v * size * Math.sin(Math.PI * x) * (MIDDLE - 1)).toFixed(1)}`;
      }
      line.current?.setAttribute("d", d);
    };
    const clock = setInterval(() => document.hidden || draw(), 50);
    return () => clearInterval(clock);
  }, [trace]);
  return (
    <svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} fill="none" aria-hidden className={`transition-opacity duration-700 ${bright ? "" : "opacity-60"}`}>
      <path ref={line} d={`M0 ${MIDDLE}H${WIDTH}`} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
