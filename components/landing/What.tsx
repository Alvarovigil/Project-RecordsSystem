"use client";

import { useEffect, useRef, useState } from "react";
import RetryImg from "@/components/ui/RetryImg";
import Chapter, { Example } from "./Chapter";
import { RevealLines } from "./Reveal";
import { Face } from "./Face";
import { OWNED, RECORDS, THREAD, src, type RecordId } from "./sample";

/**
 * 01 · Qué es: la frase, y debajo sus dos mitades dibujadas.
 *
 * A la izquierda tus discos, juntos como en una estantería, se reparten y son
 * una colección. A la derecha, la de tu gente. El disco del hilo se queda
 * encendido en las dos y se presenta: es el que lleva el resto de la página.
 */
const PEOPLE: { name: string; initials: string; records: RecordId[] }[] = [
  { name: "Luci", initials: "LA", records: ["elton", "rumours", "currents", "hotel", "sunday"] },
  { name: "Bruno", initials: "BS", records: ["guardians", "fotos", "pulp", "rumours", "arms"] },
  { name: "Inés", initials: "IC", records: ["lux", "zeppelin", "dune", "querer", "demon"] },
];

export default function What() {
  const box = useRef<HTMLDivElement>(null);
  // juntos hasta que se llega; sin JS o con el movimiento reducido, ya repartidos
  const [packed, setPacked] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.6) return;
    setPacked(true);
    const io = new IntersectionObserver(
      ([en]) => {
        if (!en.isIntersecting) return;
        io.disconnect();
        setPacked(false);
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section id="el-club" aria-labelledby="que-es" className="land-pad scroll-mt-[calc(var(--land-head)-1rem)] pb-[var(--land-s-md)] pt-[var(--land-head)]">
      <Chapter id="que-es" n="01" name="Qué es" />
      <RevealLines
        as="div"
        className="text-land-say mt-8 max-w-[17em] md:mt-12"
        lines={[
          {
            as: "h1",
            text: (
              <>
                Rackr Club es donde guardas tu colección de vinilos <span className="text-[var(--land-muted)]">y ves la de tu gente.</span>
              </>
            ),
          },
        ]}
      />

      <div ref={box} data-packed={packed || undefined} className="what mt-8 grid md:mt-12 border border-line md:grid-cols-2">
        <p className="flex items-center gap-3 border-b border-line p-3 text-body text-[var(--land-muted)] md:col-span-2 md:px-6">
          <RetryImg src={src(RECORDS[THREAD].cover)} alt="" className="h-9 w-9 shrink-0 rounded-sleeve object-cover" />
          <span>
            <span className="text-paper">Este es {RECORDS[THREAD].title}.</span> Síguelo y verás cómo funciona.
          </span>
        </p>

        <figure className="flex flex-col p-4 md:p-6">
          <figcaption className="flex items-baseline justify-between text-body text-paper">
            Tu colección <Example />
          </figcaption>
          <div aria-hidden className="what-grid mt-4 md:mt-6">
            {OWNED.map((r, i) => (
              <span
                key={r}
                className="what-cell"
                style={{ "--i": i, "--c4": i % 4, "--r4": Math.floor(i / 4), "--c6": i % 6, "--r6": Math.floor(i / 6), zIndex: i } as React.CSSProperties}
              >
                <Sleeve id={r} />
              </span>
            ))}
          </div>
        </figure>

        <figure className="flex flex-col border-t border-line p-4 md:border-l md:border-t-0 md:p-6">
          <figcaption className="flex items-baseline justify-between text-body text-paper">
            La de tu gente <Example />
          </figcaption>
          <ul className="mt-4 flex flex-1 flex-col justify-between gap-5 md:mt-6 md:gap-3">
            {PEOPLE.map((p, i) => (
              <li key={p.name} className="what-row md:grid md:grid-cols-[6.5rem_minmax(0,1fr)] md:items-center md:gap-4" style={{ "--i": i } as React.CSSProperties}>
                <p className="flex items-center gap-2.5 text-sub text-paper">
                  <Face initials={p.initials} /> {p.name}
                </p>
                <div aria-hidden className="mt-2.5 grid grid-cols-5 gap-2 md:ml-auto md:mt-0 md:w-full md:max-w-[26rem]">
                  {p.records.map((r) => (
                    <Sleeve key={r} id={r} />
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </figure>
      </div>
    </section>
  );
}

function Sleeve({ id }: { id: RecordId }) {
  return (
    <RetryImg
      src={src(RECORDS[id].cover)}
      alt=""
      className={`aspect-square w-full rounded-sleeve object-cover ${id === THREAD ? "" : "what-other"}`}
    />
  );
}
