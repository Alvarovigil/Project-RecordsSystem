"use client";

import { type ReactNode } from "react";
import Image, { type StaticImageData } from "next/image";
import RetryImg from "@/components/ui/RetryImg";
import casa from "@/public/landing/movida-pulp.webp";
import deseos from "@/public/landing/movida-lux.webp";
import racks from "@/public/landing/movida-arms.webp";
import Chapter, { Example } from "./Chapter";
import { Em, Tick, at, cover, usePlay } from "./pieces";
import { RECORDS, THREAD, type RecordId } from "./sample";

/**
 * 04 · Para qué te sirve: tres usos, un panel a todo lo ancho cada uno.
 *
 * Con sitio se quedan arriba y el siguiente se posa encima; si la ventana es
 * baja o con el movimiento reducido, van uno debajo de otro.
 */
export default function Uses() {
  return (
    <section aria-labelledby="para-que" className="land-pad pb-[var(--land-s-sm)] pt-[var(--land-s-lg)]">
      <Chapter id="para-que" n="04" name="Para qué te sirve">
        Tres cosas que hacer con tus discos.
      </Chapter>
      <div className="uses">
        <Use k={0} bg={racks} title={<>Un rack para cada <Em>momento</Em></>} text="Agrupa tus discos como quieras y ponles nombre. Un mismo disco puede estar en varios.">
          <Racks />
        </Use>
        <span id="proyecta" className="uses-anchor" />
        <Use k={1} bg={deseos} title={<>Comparte los discos que <Em>buscas</Em></>} text="Tu lista de deseos, en un enlace. Se abre sin cuenta.">
          <Wishes />
        </Use>
        <Use k={2} bg={casa} title={<>Junta los discos de <Em>casa</Em></>} text="Una sola colección con quien vives. Los repetidos salen una vez.">
          <Home />
        </Use>
      </div>
    </section>
  );
}

function Use({ k, bg, title, text, children }: { k: number; bg: StaticImageData; title: ReactNode; text: string; children: ReactNode }) {
  const ref = usePlay<HTMLElement>(0.45);
  return (
    <article ref={ref} className="use" style={{ "--k": k } as React.CSSProperties}>
      <Image src={bg} alt="" fill sizes="100vw" className="use-bg" />
      <span aria-hidden className="film" />
      <div className="use-copy">
        <h3 className="use-title">{title}</h3>
        <p className="tri-text">{text}</p>
      </div>
      <div aria-hidden className="use-stage">
        {children}
      </div>
      <Example className="tri-tag" />
    </article>
  );
}

/* ──────────────────────────────────────────────────────────── tus racks */

/** con discos que ya están en tu colección (`OWNED`) */
const MOMENTS: { name: string; records: RecordId[] }[] = [
  { name: "Domingo por la mañana", records: ["etta", THREAD, "querer", "elton"] },
  { name: "Bailar en la cocina", records: ["motomami", "estopa", "demon", "billie"] },
  { name: "Viajes en coche", records: ["hotel", "arms", "pulp", THREAD] },
];

function Racks() {
  return (
    <div className="moms">
      {MOMENTS.map(({ name, records }, i) => (
        <div key={name} className="tri-glass mom" style={at(i)}>
          <p className="truncate px-1 pb-2 pt-0.5 text-[14px] font-medium leading-tight">{name}</p>
          <div className="grid grid-cols-4 gap-1">
            {records.map((id) => (
              <RetryImg key={id} src={cover(id)} alt="" className="aspect-square w-full rounded-[3px] object-cover" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────── tus deseos */

const WISHES: RecordId[] = ["lux", "currents", "dune"];

function Wishes() {
  return (
    <div className="want">
      <div className="tri-glass want-list">
        <p className="px-2 pb-2 pt-1.5 text-[13px] text-paper/60">Tus deseos</p>
        {WISHES.map((id, i) => (
          <div key={id} className="want-row" style={at(i)}>
            <RetryImg src={cover(id)} alt="" className="h-[60px] w-[60px] rounded-[3px] object-cover" />
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-medium leading-tight">{RECORDS[id].title}</span>
              <span className="mt-1 block truncate text-[13px] text-paper/60">{RECORDS[id].artist}</span>
            </span>
          </div>
        ))}
      </div>
      <p className="want-link">
        <Tick />
        Enlace copiado
      </p>
    </div>
  );
}

/* ───────────────────────────────────────────────────────────────── en casa */

const TOGETHER: RecordId[] = ["etta", "querer", THREAD, "demon", "hotel"];

function Home() {
  return (
    <div className="home">
      <div className="home-row">
        {TOGETHER.map((id, i) => (
          <RetryImg key={id} src={cover(id)} alt="" className="home-one" style={{ ...at(i), "--s": Math.sign(i - 2), zIndex: 5 - Math.abs(i - 2) } as React.CSSProperties} />
        ))}
      </div>
      <p className="tri-glass home-says">
        <span className="flex -space-x-2">
          {["Tú", "T"].map((n) => (
            <span key={n} className="grid h-7 w-7 place-items-center rounded-full border border-ink/40 bg-paper text-[11px] font-medium text-ink">
              {n}
            </span>
          ))}
        </span>
        Tuya y de @teovidal
      </p>
    </div>
  );
}
