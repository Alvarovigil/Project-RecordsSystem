"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { COVERS, EASE, Puck, ShelfHeader, TabBar, src } from "./Device";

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
 * tray with the pressing it found, waiting for a yes; the second state is
 * the yes — the shutter, the line stops, «Añadido».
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
        <TrayCard />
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
          {on ? "Añadido a Mi Colección" : "Añadir a Mi Colección"}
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

/* ═════════════════════════════════════════════ 02 · everything about the record */

/** Rumours, as the app shows it: the US original on Warner Bros. */
const RUMOURS = {
  title: "Rumours",
  artist: "Fleetwood Mac",
  facts: ["1977", "US", "Warner Bros. Records", "BSK 3010"],
  sides: [
    {
      side: "A",
      tracks: [
        ["Second Hand News", "2:43"],
        ["Dreams", "4:14"],
        ["Never Going Back Again", "2:02"],
        ["Don't Stop", "3:11"],
        ["Go Your Own Way", "3:38"],
        ["Songbird", "3:20"],
      ],
    },
    {
      side: "B",
      tracks: [
        ["The Chain", "4:28"],
        ["You Make Loving Fun", "3:31"],
        ["I Don't Want To Know", "3:11"],
        ["Oh Daddy", "3:54"],
        ["Gold Dust Woman", "4:51"],
      ],
    },
  ],
};
const RECORD_COVER = src(COVERS.rumours);

/**
 * The record screen, as the app draws it (RecordHero + Tracklist): the sleeve
 * on its own colour, title, artist, the facts as chips, then the songs, side
 * A and side B. `view` is where this copy of the screen is scrolled: at the
 * sleeve, or down at the songs, where the second state moves on to side B.
 */
export function ScreenRecord({ on, view }: { on: boolean; view: "sleeve" | "songs" }) {
  const reduced = useReduced();
  const songs = useRef<HTMLElement>(null);
  const sideB = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ songs: 0, b: 0 });
  useEffect(() => {
    const list = songs.current;
    const b = sideB.current;
    const body = list?.offsetParent as HTMLElement | null;
    if (!list || !b || !body) return;
    // layout offsets, which the screen's scale does not touch
    const top = body.offsetTop + list.offsetTop;
    // on: side A's last songs, and side B coming up under them
    setAt({ songs: top - 24, b: body.offsetTop + b.offsetTop - 180 });
  }, []);
  const y = view === "sleeve" ? 0 : on ? at.b : at.songs;

  return (
    <div className="relative h-full overflow-hidden bg-surface">
      <motion.div
        animate={{ y: -y }}
        transition={reduced ? { duration: 0 } : { duration: 0.9, ease: EASE }}
        className="relative pb-10"
      >
        {/* the sleeve behind the sleeve, as the record screen does it */}
        <div aria-hidden className="photo-dissolve absolute inset-x-0 top-0 h-[560px] overflow-hidden">
          <RetryImg src={RECORD_COVER} alt="" className="h-full w-full scale-125 object-cover opacity-50 blur-2xl" />
        </div>

        <div className="relative flex items-center justify-between px-3 pt-[58px]">
          <Puck>
            <svg width="10" height="16" viewBox="0 0 10 16" fill="none">
              <path d="M7 1.5 L2 8 L7 14.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Puck>
          <Puck>
            <svg width="16" height="4" viewBox="0 0 16 4" fill="currentColor">
              <circle cx="2" cy="2" r="1.6" />
              <circle cx="8" cy="2" r="1.6" />
              <circle cx="14" cy="2" r="1.6" />
            </svg>
          </Puck>
        </div>

        <div className="relative px-5">
          <div className="mx-auto mt-3 w-[66%]">
            <RetryImg src={RECORD_COVER} alt="" className="aspect-square w-full rounded-sleeve object-cover shadow-device-stage" />
          </div>

          <div className="text-center">
            <h3 className="mt-6 text-[24px] font-medium leading-tight text-paper">{RUMOURS.title}</h3>
            <p className="mt-1.5 text-[15px] text-content-secondary">{RUMOURS.artist}</p>
            <ul className="mt-4 flex flex-wrap justify-center gap-1.5">
              {RUMOURS.facts.map((f) => (
                <li key={f} className="rounded-full bg-fill px-3 py-1 text-[12px] text-content-secondary">
                  {f}
                </li>
              ))}
            </ul>
          </div>

          {/* the songs, a side at a time, as Tracklist lays them out */}
          <section ref={songs} className="mt-7 overflow-hidden rounded-lg bg-fill-subtle py-5">
            <h4 className="px-5 pb-1 text-[15px] font-medium text-paper">Canciones</h4>
            {RUMOURS.sides.map(({ side, tracks }, si) => (
              <div key={side} ref={si > 0 ? sideB : undefined} className={si > 0 ? "mt-5" : "mt-3"}>
                <h5 className="label flex items-baseline gap-2 px-5 pb-1.5 text-content-faint">
                  Cara {side}
                  <span>{tracks.length}</span>
                </h5>
                <ol>
                  {tracks.map(([title, time], i) => (
                    <li key={title} className="flex items-center gap-3 px-5 py-2.5 text-[14px]">
                      <span className="mono w-5 shrink-0 text-center text-[12px] text-content-faint">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate text-paper">{title}</span>
                      <span className="mono shrink-0 text-[12px] text-content-faint">{time}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </section>
        </div>
      </motion.div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════ 03 · ordered, two ways */

/** the shelf by artist, then by year: the same six sleeves finding new places */
const BY_ARTIST = ["sunday", "arms", "etta", "rumours", "demon", "zeppelin"];
const YEAR: Record<string, number> = { etta: 1960, zeppelin: 1971, rumours: 1977, arms: 1985, sunday: 1993, demon: 2005 };
const BY_YEAR = [...BY_ARTIST].sort((a, b) => YEAR[a] - YEAR[b]);

export function ScreenSort({ on }: { on: boolean }) {
  const reduced = useReduced();
  const order = on ? BY_YEAR : BY_ARTIST;
  return (
    <div className="flex h-full flex-col bg-surface">
      <ShelfHeader name="Mi Colección" count={47} />
      <div className="flex shrink-0 gap-1.5 px-4 pt-4">
        {["Artista", "Año", "Título"].map((k) => {
          const active = k === (on ? "Año" : "Artista");
          return (
            <span
              key={k}
              className={`flex h-9 items-center rounded-full px-3.5 text-[13px] font-medium transition-colors duration-base ${
                active ? "bg-paper text-ink" : "bg-fill text-content-secondary"
              }`}
            >
              {k}
            </span>
          );
        })}
      </div>
      <div className="min-h-0 flex-1 overflow-hidden px-4 pt-5">
        <div className="grid grid-cols-2 gap-x-4 gap-y-7">
          {order.map((id) => (
            <motion.div
              key={id}
              layout={!reduced}
              transition={{ type: "spring", damping: 26, stiffness: 220 }}
            >
              <Sleeve id={id} detail={on ? String(YEAR[id]) : undefined} />
            </motion.div>
          ))}
        </div>
      </div>
      <TabBar />
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────── pieces */

/** title and artist of every sleeve the screens show */
const NAMES: Record<string, [string, string]> = {
  vandalist: ["The Vandalist", "Noga Erez"],
  rumours: ["Rumours", "Fleetwood Mac"],
  etta: ["At Last!", "Etta James"],
  zeppelin: ["Led Zeppelin IV", "Led Zeppelin"],
  demon: ["Demon Days", "Gorillaz"],
  arms: ["Brothers In Arms", "Dire Straits"],
  sunday: ["Black Sunday", "Cypress Hill"],
};

/** a sleeve in the grid, as the shelf draws it: cover, title, artist (or `detail`) */
function Sleeve({ id, detail }: { id: string; detail?: string }) {
  const [title, artist] = NAMES[id];
  return (
    <div>
      <RetryImg
        src={src(COVERS[id as keyof typeof COVERS])}
        alt=""
        className="aspect-square w-full rounded-sleeve object-cover"
      />
      <span className="mt-2 block truncate text-[13px] font-medium text-paper">{title}</span>
      <span className="block truncate text-[12px] text-content-muted">{detail ?? artist}</span>
    </div>
  );
}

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

function Strip({ ids }: { ids: string[] }) {
  return (
    <span className="flex shrink-0 overflow-hidden rounded-sleeve">
      {ids.map((c) => (
        <RetryImg key={c} src={src(c)} alt="" className="h-11 w-11 object-cover" />
      ))}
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

/** the scanner's tray: a scan is a proposal, not a save */
function TrayCard() {
  return (
    <div className="flex items-center gap-3 nest-lg bg-fill-strong nest-p-2.5 pr-3 backdrop-blur-2xl">
      <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-in">
        <RetryImg src={src(COVERS.vandalist)} alt="" className="h-full w-full object-cover" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium text-paper">The Vandalist</span>
        <span className="mt-0.5 block truncate text-[12px] text-paper/55">2024 · IL · LP · +4 ediciones</span>
      </span>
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

const BRUNO = { initials: "BS", title: "Bruno Sáez", detail: "Lo tiene en Rarezas de mercadillo" };
const CARA_B = { ids: [COVERS.rumours, COVERS.etta, COVERS.zeppelin, COVERS.arms], title: "Cara B", detail: "Luci Arroyo · 17 discos" };

/** a person who has the record */
function PersonRow({ initials, title, detail }: { initials: string; title: string; detail: string }) {
  return (
    <>
      <Face initials={initials} />
      <Text title={title} detail={detail} />
    </>
  );
}

/** a rack it lives in. `covers` shows only the first few, where room is short. */
function RackRow({ ids, title, detail, covers }: { ids: string[]; title: string; detail: string; covers?: number }) {
  return (
    <>
      <Strip ids={covers ? ids.slice(0, covers) : ids} />
      <Text title={title} detail={detail} />
    </>
  );
}

/** «Quién lo tiene»: a friend first, then a rack, as the community screen orders them */
export function WhoHasIt() {
  return (
    <div className="space-y-1 rounded-lg bg-paper/12 p-2 shadow-popover ring-1 ring-paper/[0.08] backdrop-blur-xl">
      <div className="flex items-center gap-3 p-1.5">
        <PersonRow {...BRUNO} />
      </div>
      <div className="flex items-center gap-3 p-1.5">
        <RackRow {...CARA_B} covers={2} />
      </div>
    </div>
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
