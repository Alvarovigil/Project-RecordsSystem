"use client";

import { useEffect, useRef, useState } from "react";
import RetryImg from "@/components/ui/RetryImg";
import { ChapterName } from "./Chapter";
import { RECORDS, src, type RecordId } from "./sample";

/**
 * 02 · Por qué: la pregunta de la que salió Rackr, y lo que pasa al bajar.
 *
 * Seis colecciones sueltas y apagadas alrededor de la pregunta. Con el scroll,
 * una línea va de una a otra por el disco que tienen las dos, se encienden, y
 * la pregunta deja paso a la respuesta. La línea siempre une el mismo disco:
 * eso es lo que hace la app, no un adorno.
 *
 * El progreso va en `--p` (0 a 1) y lo demás sale de ahí en CSS (`.isl-*` en
 * globals.css): React solo se entera de cuándo cambia la frase. Con el
 * movimiento reducido no se queda fija: todo unido y las dos frases seguidas.
 */
const ISLANDS: { of: string; records: RecordId[] }[] = [
  { of: "Tú", records: ["rumours", "etta", "arms", "billie"] },
  { of: "Luci", records: ["hotel", "elton", "estopa", "rumours"] },
  { of: "Bruno", records: ["guardians", "fotos", "rumours", "currents"] },
  { of: "Inés", records: ["sunday", "zeppelin", "currents", "pulp"] },
  { of: "Teo", records: ["lux", "pulp", "querer", "dune"] },
  { of: "Vera", records: ["demon", "dune", "etta", "motomami"] },
];

/** cada tramo: del disco de una colección al mismo disco en la siguiente */
const LINKS = ISLANDS.map((a, i) => {
  const next = (i + 1) % ISLANDS.length;
  return { from: i, to: next, record: a.records.find((r) => ISLANDS[next].records.includes(r))! };
});

const shared = (i: number, r: RecordId) => LINKS.some((l) => l.record === r && (l.from === i || l.to === i));

export default function Islands() {
  const section = useRef<HTMLElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const [paths, setPaths] = useState<string[]>([]);
  const [answered, setAnswered] = useState(false);

  // las líneas, de centro a centro de cada funda, en píxeles de la escena
  useEffect(() => {
    const box = pin.current;
    if (!box) return;
    const measure = () => {
      const o = box.getBoundingClientRect();
      const at = (i: number, r: RecordId) => {
        const b = box.querySelector(`[data-sleeve="${i}-${r}"]`)!.getBoundingClientRect();
        return [b.left - o.left + b.width / 2, b.top - o.top + b.height / 2];
      };
      setPaths(
        LINKS.map(({ from, to, record }) => {
          const [x1, y1] = at(from, record);
          const [x2, y2] = at(to, record);
          return `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`;
        }),
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = section.current;
    const box = pin.current;
    if (!el || !box) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      box.style.setProperty("--p", "1");
      return;
    }
    let frame = 0;
    const read = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - box.clientHeight)));
      box.style.setProperty("--p", p.toFixed(4));
      setAnswered(p > 0.52);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section ref={section} aria-labelledby="por-que" className="relative motion-safe:h-[230svh]">
      <div ref={pin} className="isl relative h-[100svh] min-h-[560px] overflow-hidden motion-safe:sticky motion-safe:top-0">
        <svg aria-hidden className="absolute inset-0 h-full w-full text-paper/45" fill="none">
          {paths.map((d, i) => (
            <path key={i} d={d} pathLength={1} className="isl-line" style={{ "--i": i } as React.CSSProperties} stroke="currentColor" />
          ))}
        </svg>

        <div aria-hidden>
          {ISLANDS.map(({ of, records }, i) => (
            <div key={of} className="isl-group" style={{ "--i": i } as React.CSSProperties}>
              <div className="grid grid-cols-2 gap-1 md:gap-1.5">
                {records.map((r) => (
                  <RetryImg
                    key={r}
                    data-sleeve={`${i}-${r}`}
                    src={src(RECORDS[r].cover)}
                    alt=""
                    className={`isl-sleeve aspect-square w-full rounded-sleeve object-cover ${shared(i, r) ? "isl-shared" : ""}`}
                  />
                ))}
              </div>
              <p className="mt-2 max-[359px]:hidden text-caption text-[var(--land-muted)] md:text-sub">{of}</p>
            </div>
          ))}
        </div>

        <div className="land-pad absolute inset-x-0 top-[var(--land-head)] z-10 max-[359px]:sr-only">
          <ChapterName id="por-que" n="02" name="Por qué" />
        </div>

        <div className="land-pad relative z-[5] flex h-full flex-col items-center justify-center text-center">
          <span
            aria-hidden
            className="absolute left-1/2 top-1/2 -z-10 h-[46%] motion-reduce:h-[75%] w-[min(820px,130%)] -translate-x-1/2 -translate-y-1/2 bg-[radial-gradient(closest-side,rgb(var(--ink-rgb))_45%,transparent)]"
          />
          {/* las dos frases ocupan el mismo sitio, para que nada se mueva al cambiar */}
          <div className="grid max-w-[40rem] items-center motion-reduce:gap-6">
            <p
              className={`isl-say text-land-h2 [text-wrap:balance] motion-safe:col-start-1 motion-safe:row-start-1 ${
                answered ? "isl-gone" : ""
              }`}
            >
              <span className="block text-[var(--land-muted)] [text-wrap:balance]">Tus discos están en casa y solo los ves tú.</span>
              <span className="mt-[0.35em] block [text-wrap:balance]">¿Por qué nuestras colecciones viven aisladas?</span>
            </p>
            <div
              className={`isl-say motion-safe:col-start-1 motion-safe:row-start-1 ${answered ? "" : "isl-later"}`}
            >
              <p className="mx-auto max-w-[7.5em] max-[359px]:max-w-none text-land-h2 [text-wrap:balance] md:max-w-none">En Rackr, las colecciones están conectadas.</p>
              <p className="mx-auto mt-4 max-w-[17rem] md:max-w-[30rem] text-land-quote text-[var(--land-muted)] [text-wrap:balance]">
                Cuando alguien tiene un disco tuyo, lo ves. Y ves qué más tiene.
              </p>
              <p className="mono mt-5 text-sub uppercase tracking-[0.04em] text-[var(--land-muted)]">Colecciones de ejemplo</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
