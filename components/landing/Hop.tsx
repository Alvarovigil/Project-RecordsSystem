"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import RetryImg from "@/components/ui/RetryImg";
import { src } from "./Device";
import { RevealLines } from "./Reveal";
import { RECORDS, racksWith, type RecordId } from "./sample";
import { Face } from "./Screens";

/**
 * R2 · De un disco a otro: la app, para probarla sin entrar.
 *
 * Es «Racks donde está» de la ficha de un disco, con gente de ejemplo: el
 * disco, los tres racks donde aparece y lo que hay al lado en cada uno. Tocar
 * una portada lleva a ese disco, que está en otros tres. Abajo se va llenando
 * el camino. No se guarda nada ni se pide nada a la red.
 *
 * Cada disco está en tres racks de seis (ver sample.ts), así que el marco no
 * cambia de alto al saltar.
 */
const START: RecordId = "rumours";
const SLOTS = 8;

export default function Hop() {
  const [trail, setTrail] = useState<RecordId[]>([START]);
  const sleeve = useRef<HTMLImageElement>(null);
  const now = trail[trail.length - 1];
  const record = RECORDS[now];
  const hops = trail.length - 1;

  /** la portada tocada vuela hasta el sitio de la grande */
  const go = (id: RecordId, from?: Element) => {
    const big = sleeve.current;
    setTrail((t) => [...t, id]);
    if (!from || !big || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const a = from.getBoundingClientRect();
    const b = big.getBoundingClientRect();
    big.animate(
      [
        { transformOrigin: "0 0", transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})` },
        { transformOrigin: "0 0", transform: "none" },
      ],
      { duration: 560, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  };

  const shown = trail.slice(-SLOTS);

  return (
    <section aria-labelledby="hop-title" className="land-pad pb-[var(--land-s-lg)] pt-[var(--land-s-md)]">
      <RevealLines
        id="hop-title"
        className="text-land-h2"
        lines={[
          { text: "Empieza por un disco." },
          { text: "A ver en cuál acabas.", className: "text-[var(--land-muted)]" },
        ]}
      />

      <div className="mt-[var(--land-s-sm)] border border-line">
        <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-3 text-sub text-[var(--land-muted)] md:px-6">
          <span>Toca una portada</span>
          <span className="mono uppercase tracking-[0.04em]">Ejemplo</span>
        </div>

        <div className="md:grid md:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
          <div className="sticky top-[var(--land-head)] z-20 flex items-center gap-4 border-b border-line bg-ink p-4 md:static md:flex-col md:items-start md:justify-center md:gap-6 md:border-b-0 md:border-r md:p-6">
            <RetryImg
              ref={sleeve}
              src={src(record.cover)}
              alt=""
              className="relative z-20 aspect-square w-20 shrink-0 rounded-sleeve object-cover shadow-popover md:w-full"
            />
            <div className="min-w-0" aria-live="polite">
              <p className="truncate text-title font-medium text-paper md:text-land-quote">{record.title}</p>
              <p className="mt-1 truncate text-body text-[var(--land-muted)]">
                {record.artist} · {record.year}
              </p>
            </div>
          </div>

          <div>
            <p className="px-4 pt-4 text-body text-paper md:px-6 md:pt-6">Racks donde está</p>
            <ul key={hops} className="hop-in divide-y divide-line">
              {racksWith(now).map((rack) => (
                <li
                  key={rack.title}
                  className="px-4 py-3.5 md:px-6 md:py-5 lg:grid lg:grid-cols-[14.75rem_minmax(0,1fr)] lg:items-center lg:gap-6"
                >
                  <div className="flex items-center gap-3">
                    <span className="max-md:hidden">
                      <Face initials={rack.initials} />
                    </span>
                    <p className="flex min-w-0 flex-1 items-baseline justify-between gap-3 leading-tight md:block">
                      <span className="block truncate text-body text-paper">{rack.title}</span>
                      <span className="block shrink-0 text-sub text-[var(--land-muted)] md:mt-0.5">{rack.owner}</span>
                    </p>
                  </div>
                  <ul className="mt-2.5 grid grid-cols-5 gap-2 md:mt-3 md:gap-3 lg:mt-0">
                    {rack.records
                      .filter((r) => r !== now)
                      .map((r) => (
                        <li key={r}>
                          <button
                            type="button"
                            onClick={(e) => go(r, e.currentTarget)}
                            aria-label={`Ir a ${RECORDS[r].title}, de ${RECORDS[r].artist}`}
                            className="hop-cover pressable block w-full rounded-sleeve"
                          >
                            <RetryImg
                              src={src(RECORDS[r].cover)}
                              alt=""
                              className="aspect-square w-full rounded-sleeve object-cover"
                            />
                          </button>
                        </li>
                      ))}
                  </ul>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* el camino: los huecos se llenan con cada salto */}
        <div className="flex flex-col gap-4 border-t border-line p-4 md:px-6 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
          <ol aria-hidden className="flex gap-1.5 md:gap-2">
            {Array.from({ length: SLOTS }, (_, i) => (
              <li key={i} className="aspect-square w-9 rounded-sleeve border border-line md:w-11">
                {shown[i] && (
                  <RetryImg
                    key={`${i}-${shown[i]}`}
                    src={src(RECORDS[shown[i]].cover)}
                    alt=""
                    className="hop-in h-full w-full rounded-sleeve object-cover"
                  />
                )}
              </li>
            ))}
          </ol>
          <div className="flex min-w-0 items-center justify-between gap-4">
            <p className="flex min-h-[4.5em] min-w-0 items-center text-sub text-[var(--land-muted)] md:min-h-0">
              <span>
              {hops === 0 ? (
                "Aquí se queda tu camino."
              ) : (
                <>
                  De <span className="text-paper">{RECORDS[trail[0]].title}</span> a{" "}
                  <span className="text-paper">{record.title}</span> en {hops} {hops === 1 ? "salto" : "saltos"}
                </>
              )}
              </span>
            </p>
            <Link
              href="/entrar"
              className="pressable inline-flex h-11 shrink-0 select-none items-center rounded-full bg-paper px-5 text-body font-medium text-ink transition-colors hover:bg-paper/85"
            >
              Hazlo con los tuyos
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
