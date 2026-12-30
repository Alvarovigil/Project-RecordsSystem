"use client";

import { useEffect, useRef, useState } from "react";
import RetryImg from "@/components/ui/RetryImg";
import { src } from "./Device";
import { RevealLines } from "./Reveal";
import { RECORDS, type RecordId } from "./sample";

/**
 * R6 · Compartir la colección: dos se juntan en una.
 *
 * Ocho discos de cada uno, cuatro repetidos: al juntarse, los repetidos caen
 * uno encima de otro y quedan doce. Las cuentas son las de las fundas que se
 * ven. Pasa solo al llegar, y el botón lo deshace: también en la app se puede
 * dejar, y cada uno se queda con los suyos.
 *
 * Dónde va cada funda, en celdas; el tamaño de la celda y qué columna usa cada
 * pantalla están en globals.css (`.join`).
 */
const BOTH: RecordId[] = ["rumours", "etta", "currents", "billie"];
const MINE: RecordId[] = ["rumours", "motomami", "etta", "zeppelin", "demon", "currents", "hotel", "billie"];
const THEIRS: RecordId[] = ["pulp", "rumours", "lux", "billie", "etta", "dune", "currents", "estopa"];
const ALL = [...new Set([...MINE, ...THEIRS])];

const cell = (i: number, columns: number) => [i % columns, Math.floor(i / columns)];

const PIECES = [MINE, THEIRS].flatMap((side, s) =>
  side.map((id, i) => {
    const [c, r] = cell(i, 4);
    const end = ALL.indexOf(id);
    const [pc, pr] = cell(end, 4);
    const [wc, wr] = cell(end, 6);
    return {
      key: `${s}-${id}`,
      id,
      // el repetido del otro llega debajo y se queda tapado
      under: s === 1 && BOTH.includes(id),
      style: {
        "--i": i,
        // teléfono: una encima de otra; juntas, tres filas de cuatro
        "--pc0": c,
        "--pr0": r + (s ? 3.3 : 0.6),
        "--pc1": pc,
        "--pr1": pr + 1.4,
        // ancho: una al lado de otra; juntas, dos filas de seis
        "--wc0": c + s * 5,
        "--wr0": r + 0.45,
        "--wc1": wc + 1.5,
        "--wr1": wr + 0.45,
      } as React.CSSProperties,
    };
  }),
);

export default function Together() {
  const box = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let timer = 0;
    const io = new IntersectionObserver(
      ([en]) => {
        if (!en.isIntersecting) return;
        io.disconnect();
        timer = window.setTimeout(() => setOn(true), 900);
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <section aria-labelledby="together-title" className="land-pad pb-[var(--land-s-sm)] pt-[var(--land-s-lg)]">
      <div className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
        <RevealLines
          id="together-title"
          className="text-land-h2"
          lines={[
            { text: "¿Discos a medias? Junta las colecciones." },
            { text: "El que tenéis los dos sale una sola vez.", className: "text-[var(--land-muted)]" },
          ]}
        />
        <button
          type="button"
          onClick={() => setOn((v) => !v)}
          className="pressable h-12 shrink-0 self-start rounded-full bg-surface-pill px-5 text-body text-paper transition-colors duration-base ease-out hover:bg-paper hover:text-ink md:self-auto"
        >
          {/* las dos palabras guardan el ancho */}
          <span className="grid">
            <span aria-hidden={on} className={`col-start-1 row-start-1 ${on ? "invisible" : ""}`}>Juntarlas</span>
            <span aria-hidden={!on} className={`col-start-1 row-start-1 ${on ? "" : "invisible"}`}>Separarlas</span>
          </span>
        </button>
      </div>

      <div
        ref={box}
        data-on={on || undefined}
        role="img"
        aria-label={
          on
            ? `Una sola colección con ${ALL.length} discos`
            : `Dos colecciones de ejemplo, con ${MINE.length} discos cada una`
        }
        className="join mt-[var(--land-s-sm)]"
      >
        <JoinLabel className="join-a" name="Tú" n={MINE.length} />
        <JoinLabel className="join-b" name="Teo" n={THEIRS.length} />
        <JoinLabel className="join-ab" name="Vuestra colección" n={ALL.length} />
        {PIECES.map((p) => (
          <span key={p.key} className={`join-cell ${p.under ? "" : "z-10"}`} style={p.style}>
            <RetryImg src={src(RECORDS[p.id].cover)} alt="" className="h-full w-full rounded-sleeve object-cover" />
          </span>
        ))}
      </div>
      <p className="mono mt-6 text-sub uppercase tracking-[0.04em] text-[var(--land-muted)]">Colecciones de ejemplo</p>
      <p className="mt-3 max-w-[34rem] text-body text-[var(--land-muted)]">
        Invitas a alguien de Rackr y, cuando acepta, los dos veis la misma colección. Si un día lo dejáis, cada cual se queda con sus discos.
      </p>
    </section>
  );
}

function JoinLabel({ name, n, className }: { name: string; n: number; className: string }) {
  return (
    <span className={`join-label text-body text-paper ${className}`}>
      {name} <span className="text-[var(--land-muted)]">{n} discos</span>
    </span>
  );
}
