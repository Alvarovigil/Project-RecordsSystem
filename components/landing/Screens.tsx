"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { COVERS, src } from "./Device";
import { RECORDS, type RecordId } from "./sample";
import { Disc } from "@/components/record/Disc";
import type { Dressing } from "@/lib/vinyl/paint";

import RetryImg from "@/components/ui/RetryImg";
/**
 * The screens of the app the landing is built on.
 *
 * Not screenshots and not illustrations: the real interface, in the real
 * classes, at the real sizes — see `Screen` in Device. A landing that draws
 * its own approximation of a product is writing a cheque the first launch has
 * to cash.
 *
 * Each one has two states, like 108's cards: `on` is the second — on hover
 * with a mouse, on a tap with a finger. Under reduced motion the change is
 * still there, it just does not travel.
 */

/** the reader's preference, read after mounting so the server's HTML matches */
function useReduced() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  return reduced;
}

/* ═══════════════════════════════════════════════════════════ 01 · the scan */

/**
 * The camera on the back of a sleeve, the red line reading the code, and the
 * tray with the three it has read so far, waiting for a yes; the second state
 * is the yes — the shutter, the line stops, «3 discos añadidos».
 */
export function ScreenScan({ on }: { on: boolean }) {
  const reduced = useReduced();
  return (
    <div className="relative flex h-full flex-col bg-black">
      {/* a clean camera: a little light in the middle, nothing out of focus */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_32%,rgb(var(--paper-rgb)/0.1),transparent_65%)]" />

      {/* the shutter: the only feedback a camera can give that needs no word */}
      <AnimatePresence>
        {on && !reduced && (
          <motion.div
            initial={{ opacity: 0.6 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="pointer-events-none absolute inset-0 z-40 bg-paper"
          />
        )}
      </AnimatePresence>

      <div className="relative z-10 flex shrink-0 items-center gap-2 px-3 pt-[58px]">
        <Round>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
            <path d="M3 3 L13 13 M13 3 L3 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </Round>
        {/* the destination, stated before anything is read */}
        <span className="flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-white/10 px-4 text-paper">
          <span className="truncate text-[13px] font-medium">Mi Colección</span>
          <svg width="9" height="9" viewBox="0 0 8 8" fill="none" className="text-paper/60">
            <path d="M1 2.5 L4 5.5 L7 2.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
        </span>
        <Round>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
            <path d="M8 1 L3.5 9 H7.5 L6.5 15 L12.5 6.5 H8.5 Z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
          </svg>
        </Round>
      </div>

      <div className="relative z-10 flex flex-col items-center px-6 pt-10">
        <div
          className={`relative aspect-[9/5] w-full max-w-[300px] overflow-hidden rounded-md transition-colors duration-base ${
            on ? "bg-paper/20" : "bg-paper/10"
          }`}
        >
          {(
            [
              "-top-px -left-px border-t-2 border-l-2",
              "-top-px -right-px border-t-2 border-r-2",
              "-bottom-px -left-px border-b-2 border-l-2",
              "-bottom-px -right-px border-b-2 border-r-2",
            ] as const
          ).map((pos) => (
            <span key={pos} className={`absolute h-7 w-7 border-paper ${pos}`} />
          ))}
          {/* the barcode on the back of the sleeve, what the line is reading */}
          <Barcode />
          {!on && (
            <motion.span
              initial={{ y: 10 }}
              animate={reduced ? { y: FINDER_H / 2 } : { y: [10, FINDER_H - 12, 10] }}
              transition={reduced ? { duration: 0 } : { duration: 2.4, ease: "easeInOut", repeat: Infinity }}
              className="absolute inset-x-0 top-0 h-[3px] bg-accent shadow-scan"
            />
          )}
        </div>
        <p className="mt-4 text-center text-[13px] text-paper/70">Apunta al código de barras de la contraportada</p>
      </div>

      {/* the tray: a scan is a proposal, not a save */}
      <div className="relative z-20 mt-6 shrink-0 space-y-2.5 px-3">
        <Tray />
        <span
          className={`flex h-12 items-center justify-center gap-2 rounded-control text-[14px] font-semibold transition-colors duration-base ${
            on ? "bg-fill-strong text-paper" : "bg-paper text-ink"
          }`}
        >
          {on && (
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className="text-accent">
              <path d="M2.5 7.4 L5.6 10.5 L11.5 3.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
          {on ? "3 discos añadidos" : "Añadir 3 a Mi Colección"}
        </span>
      </div>
    </div>
  );
}

/** the viewfinder, in the screen's own pixels: 300 wide at 9:5 */
const FINDER_H = 300 * (5 / 9);

/** a barcode, drawn: bars of four widths at a fixed rhythm, so it never changes between renders */
function Barcode() {
  const bars = [3, 1, 2, 1, 1, 3, 2, 1, 4, 1, 2, 2, 1, 3, 1, 1, 2, 4, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2, 1, 4, 1, 1, 2, 3, 1];
  return (
    <span aria-hidden className="absolute inset-x-10 inset-y-8 flex items-stretch justify-center gap-[3px] opacity-80">
      {bars.map((w, i) => (
        <span key={i} className="bg-paper" style={{ width: w * 1.5 }} />
      ))}
    </span>
  );
}

/* ═════════════════════════════════════════════════════════ 02 · the search */

/** what is typed and what answers, before and after: an artist, then a title */
const SEARCHES: { q: string; found: RecordId[] }[] = [
  { q: "rosalía", found: ["lux", "motomami", "querer"] },
  { q: "at last", found: ["etta"] },
];

export function ScreenSearch({ on }: { on: boolean }) {
  const { q, found } = SEARCHES[on ? 1 : 0];
  return (
    <div className="flex h-full flex-col bg-surface px-4 pt-[62px]">
      <div className="flex h-12 items-center gap-3 rounded-full bg-fill px-4 text-paper">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="shrink-0 text-content-muted">
          <circle cx="7" cy="7" r="4.8" stroke="currentColor" strokeWidth="1.4" />
          <path d="M10.6 10.6 L14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
        <span className="text-[16px]">
          {q}
          <span className="ml-px inline-block h-[18px] w-[2px] translate-y-[3px] bg-accent" />
        </span>
      </div>
      <ul key={q} className="hop-in mt-4 divide-y divide-line">
        {found.map((id) => (
          <li key={id} className="flex items-center gap-3.5 py-3.5">
            <RetryImg src={src(RECORDS[id].cover)} alt="" className="h-16 w-16 shrink-0 rounded-sleeve object-cover" />
            <Text title={RECORDS[id].title} detail={`${RECORDS[id].artist} · ${RECORDS[id].year}`} />
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-fill text-paper">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M7 2v10M2 7h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ═════════════════════════════════════════════════ 03 · the record, taken out */

/** esta edición, como la lee la app: azul y naranja, con su galleta y su cara A */
const SPLATTER: Dressing = {
  look: {
    finish: "splatter",
    sheer: false,
    colors: [
      { name: "azul", hex: "#1f5fc4" },
      { name: "naranja", hex: "#ee6c1f" },
    ],
  },
  size: 12,
  print: {
    title: "Hit Me Hard And Soft",
    artist: "Billie Eilish",
    label: "Darkroom",
    year: 2025,
    side: "A",
    songs: ["Skinny", "Lunch", "Chihiro", "Birds Of A Feather", "Wildflower", "The Greatest"],
  },
  inks: [
    [18, 34, 58],
    [226, 224, 216],
  ],
  seed: 34,
};

/** the sleeve with its record showing an edge; the second state takes it out and it turns */
export function TakenOut({ on }: { on: boolean }) {
  return (
    <div className="relative aspect-square w-full">
      <span
        className={`absolute inset-[2%] transition-transform duration-[900ms] ease-[var(--ease-smooth)] motion-reduce:transition-none ${
          on ? "translate-x-[62%]" : "translate-x-[22%]"
        }`}
      >
        <Disc dress={SPLATTER} spinning={on} />
      </span>
      <RetryImg
        src={src(COVERS.billie)}
        alt=""
        className="relative h-full w-full rounded-sleeve object-cover shadow-shot"
      />
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────── pieces */

function Round({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-paper backdrop-blur-md">
      {children}
    </span>
  );
}

/** a person: initials, never a stock face */
export function Face({ initials, size = "md" }: { initials: string; size?: "md" | "lg" }) {
  return (
    <span
      className={`mono flex shrink-0 items-center justify-center rounded-full bg-paper/10 text-paper/70 ${
        size === "lg" ? "h-16 w-16 text-[17px] md:h-24 md:w-24 md:text-[22px]" : "h-11 w-11 text-[12px]"
      }`}
    >
      {initials}
    </span>
  );
}

function Text({ title, detail }: { title: string; detail: string }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-[13px] font-medium text-paper">{title}</span>
      <span className="mt-0.5 block truncate text-[12px] text-content-muted">{detail}</span>
    </span>
  );
}

/* ═══════════════════════════════════════ shared pieces: one drawing per thing */

/** the scanner's tray: what it has read so far, the last one in front */
const READ: { cover: string; title: string; detail: string }[] = [
  { cover: COVERS.demon, title: "Demon Days", detail: "Gorillaz" },
  { cover: COVERS.sunday, title: "Black Sunday", detail: "Cypress Hill" },
  { cover: COVERS.vandalist, title: "The Vandalist", detail: "2024 · LP · +4 ediciones" },
];

function Tray() {
  return (
    <div className="space-y-2">
      {READ.map((r, i) => (
        <div
          key={r.title}
          className="flex items-center gap-3 nest-lg bg-fill-strong nest-p-2.5 pr-3 backdrop-blur-2xl"
          style={{ transform: `scale(${1 - (READ.length - 1 - i) * 0.035})`, transformOrigin: "bottom center" }}
        >
          <RetryImg src={src(r.cover)} alt="" className="h-11 w-11 shrink-0 rounded-in object-cover" />
          <Text title={r.title} detail={r.detail} />
        </div>
      ))}
    </div>
  );
}

/** the acknowledgement «Ya lo tengo» leaves, with its undo; the red tick is the one live thing */
export function GotItToast() {
  return (
    <span className="flex items-center gap-2.5 rounded-full bg-surface-pill py-1.5 pl-1.5 pr-3 shadow-pill">
      <span className="relative h-8 w-8 shrink-0">
        <RetryImg src={src(COVERS.dune)} alt="" className="h-8 w-8 rounded-full object-cover" />
        <span className="absolute -bottom-1 -right-1 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-surface-pill text-accent">
          <svg width="12" height="12" viewBox="0 0 14 14" fill="none">
            <path d="M2.5 7.4 L5.6 10.5 L11.5 3.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </span>
      <span className="whitespace-nowrap text-[13px] text-paper">Dune → Mi Colección</span>
      {/* quiet: in a picture it must not look like something to press */}
      <span className="ml-1 text-[12px] text-paper/40">Deshacer</span>
    </span>
  );
}

/**
 * The button the app puts beside a collector: «Seguir», then «Siguiendo».
 * The two labels share one width, as in FollowButton, so nothing moves.
 */
export function FollowButton({ following }: { following: boolean }) {
  return (
    <span className="relative grid shrink-0 text-[14px] font-medium">
      {/* the longer label holds the width */}
      <span className="invisible col-start-1 row-start-1 px-5">Siguiendo</span>
      <span
        className={`col-start-1 row-start-1 flex h-11 items-center justify-center rounded-full border px-5 transition-colors duration-base ${
          following ? "border-line-strong text-content-secondary" : "border-transparent bg-paper text-ink"
        }`}
      >
        {following ? "Siguiendo" : "Seguir"}
      </span>
    </span>
  );
}
