"use client";

import { type ReactNode, useEffect, useRef } from "react";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { Disc } from "@/components/record/Disc";
import RetryImg from "@/components/ui/RetryImg";
import { openEntry } from "@/lib/entry-door";
import { tintOf } from "@/lib/vinyl/paint";
import { paperInks } from "@/lib/vinyl/paper";
import { PLAIN } from "@/lib/vinyl/pressing";
import colecciona from "@/public/landing/colecciona.webp";
import comparte from "@/public/landing/comparte.webp";
import descubre from "@/public/landing/descubre.webp";
import Chapter from "./Chapter";
import { Em, Scan, Tick, at, cover } from "./pieces";
import { RECORDS, THREAD, type RecordId } from "./sample";

/**
 * 03 · Cómo funciona: tres tarjetas altas, una al lado de otra.
 *
 * La que se señala se ensancha y las otras le hacen sitio, su fondo se acerca
 * y su pieza se mueve una vez. Cada tarjeta entera es el enlace. En un
 * teléfono van una debajo de otra y la pieza se mueve al llegar a ella.
 *
 * Los fondos son portadas de la colección de ejemplo, movidas como en una foto
 * de larga exposición (public/landing/CREDITOS.md).
 */
const thread = RECORDS[THREAD];

export default function Steps() {
  const row = useRef<HTMLDivElement>(null);

  // sin ratón no hay a quién señalar: la pieza se mueve al llegar a su tarjeta
  useEffect(() => {
    const el = row.current;
    if (!el || window.matchMedia("(hover: hover)").matches) return;
    const io = new IntersectionObserver(
      (seen) => seen.forEach((en) => (en.target as HTMLElement).toggleAttribute("data-on", en.isIntersecting)),
      { threshold: 0.55 },
    );
    for (const panel of el.children) io.observe(panel);
    return () => io.disconnect();
  }, []);

  return (
    <section aria-labelledby="como-funciona" className="land-pad pt-[var(--land-s-md)]">
      <Chapter id="como-funciona" n="03" name="Cómo funciona">
        Tres pasos, con el mismo disco.
      </Chapter>
      <div ref={row} className="tri">
        <Panel
          id="colecciona"
          href="/coleccion"
          bg={colecciona}
          name="Colecciona"
          text={<>Escanea el código de un disco y guárdalo en tu <Em>colección</Em></>}
          go="Empezar la mía"
        >
          <Add />
        </Panel>
        <Panel
          id="comparte"
          href="/entrar"
          bg={comparte}
          name="Comparte"
          text={<>Tus discos y tus racks, en una <Em>imagen</Em> con su enlace</>}
          go="Entrar gratis"
          main
        >
          <Share />
        </Panel>
        <Panel
          href="/explorar"
          bg={descubre}
          name="Descubre"
          text={<>Mira qué pone otra gente al lado de tus <Em>discos</Em></>}
          go="Explorar racks"
        >
          <Discover />
        </Panel>
      </div>
    </section>
  );
}

function Panel({ id, href, bg, name, text, go, main, children }: { id?: string; href: string; bg: StaticImageData; name: string; text: ReactNode; go: string; main?: boolean; children: ReactNode }) {
  return (
    <Link
      id={id}
      href={href}
      // la portada no adelanta el código de la estantería
      prefetch={href === "/coleccion" ? false : undefined}
      onClick={(e) => {
        // entrar se abre encima, sin dejar la página; con otra pestaña o sin ella, a /entrar
        if (href !== "/entrar" || e.metaKey || e.ctrlKey || e.shiftKey) return;
        if (openEntry()) e.preventDefault();
      }}
      className="tri-panel"
    >
      <Image src={bg} alt="" fill sizes="(max-width: 860px) 100vw, 50vw" className="tri-bg" />
      <span aria-hidden className="film" />
      <span className="tri-stage" aria-hidden>
        {children}
      </span>
      <span className="tri-copy">
        <span role="heading" aria-level={3} className="tri-name">{name}</span>
        <span className="tri-text">{text}</span>
        <span className="tri-go" data-main={main || undefined}>
          {go}
          <svg width="17" height="10" viewBox="0 0 17 10" fill="none" aria-hidden>
            <path d="M0.5 5 H15.5 M11.8 1.3 L15.5 5 L11.8 8.7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </span>
    </Link>
  );
}

/* ─────────────────────────────────────── Colecciona: la ficha de un disco */

const VINYL = {
  look: PLAIN,
  size: 12 as const,
  print: { title: thread.title, artist: thread.artist, label: null, catno: null, year: thread.year },
  inks: paperInks([[214, 205, 186], [40, 38, 36]], tintOf(PLAIN)),
  seed: 5,
};

function Add() {
  return (
    <span className="tri-ui w-[min(360px,86%)] justify-items-center gap-3">
      <span className="tri-glass tri-window">
        <span className="scan">
          <Scan id={THREAD}>
            <span className="scan-disc">
              <Disc dress={VINYL} />
            </span>
          </Scan>
          <span className="scan-text">
            <span className="block text-[15px] font-medium leading-tight">{thread.title}</span>
            <span className="mt-0.5 block text-[12px] text-paper/55">{thread.artist}</span>
            <span className="scan-done">
              <Tick /> En tu colección
            </span>
          </span>
        </span>
      </span>
      <span className="flex flex-wrap justify-center gap-1.5">
        {["Sobremesa", "En el coche", "Todos los racks que quieras"].map((r, i) => (
          <span key={r} className="tri-glass tri-chip" style={at(i)}>
            {r}
          </span>
        ))}
      </span>
    </span>
  );
}

/* ───────────────────────────────── Comparte: las imágenes que hace Rackr */

const CARDS: { title: string; records: RecordId[] }[] = [
  { title: "Rumours", records: [THREAD] },
  { title: "Sobremesa", records: [THREAD, "etta", "querer", "elton"] },
  { title: "Colección", records: ["motomami", "demon", THREAD, "zeppelin"] },
];

function Share() {
  return (
    <span className="tri-ui w-[min(320px,86%)] gap-2.5">
      <span className="tri-glass tri-bubble">Lo que pongo cuando la cena se alarga</span>
      <span className="tri-glass tri-reply">
        <span className="grid h-[22px] w-[22px] place-items-center rounded-full bg-paper text-ink">
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
            <path d="M5 7 L7 5 M5.4 3.2 L6.6 2 a2.4 2.4 0 0 1 3.4 3.4 L8.8 6.6 M6.6 8.8 L5.4 10 A2.4 2.4 0 0 1 2 6.6 L3.2 5.4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
        </span>
        rackr.club/u/tu/sobremesa
      </span>
      <span className="tri-glass tri-cards">
        {CARDS.map((c, i) => (
          <span key={c.title} className="tri-card" style={at(i)}>
            <span className={`grid ${c.records.length > 1 ? "grid-cols-2" : ""}`}>
              {c.records.map((r) => (
                <RetryImg key={r} src={cover(r)} alt="" className="aspect-square w-full object-cover" />
              ))}
            </span>
            <span className="truncate text-center text-[11px] leading-tight">{c.title}</span>
          </span>
        ))}
      </span>
    </span>
  );
}

/* ─────────────────────── Descubre: un rack de otra gente con tu disco dentro */

const BESIDE: RecordId[] = [THREAD, "etta", "zeppelin", "arms", "hotel"];

function Discover() {
  return (
    <span className="tri-ui w-[min(300px,84%)] gap-2.5">
      <span className="tri-glass tri-rack">
        <span className="text-[64px] font-medium leading-[0.86] tracking-[-0.06em]">Cara B</span>
        <span className="text-[13px] text-paper/70">un rack de @martalp</span>
        <span className="flex gap-1.5">
          {BESIDE.map((r, i) => (
            <RetryImg key={r} src={cover(r)} alt="" className="tri-mini" style={at(i)} />
          ))}
        </span>
      </span>
      <span className="tri-glass tri-who">
        <RetryImg src={cover(THREAD)} alt="" className="aspect-square w-[84px] rounded-[5px] object-cover" />
        <span className="grid gap-1.5 text-[14px]">
          {["Lo tienes tú", "Lo tiene @martalp", "Lo tiene @nico33"].map((p, i) => (
            <span key={p} className="tri-check" style={at(i)}>
              <Tick /> {p}
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}
