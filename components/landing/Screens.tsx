"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Device, { COVERS, EASE, ShelfHeader, TabBar, src, useOnScreen } from "./Device";

import RetryImg from "@/components/ui/RetryImg";
/**
 * Three moments of the app, each one the argument of the section it sits in.
 *
 * Not screenshots and not illustrations: the real interface, in the real
 * classes, at the real sizes — see `Device`. A landing that draws its own
 * approximation of a product is writing a cheque the first launch has to
 * cash.
 *
 * Every one of them loops a single errand rather than posing. A still of a
 * grid says "there are records in here", which nobody doubted; the point of
 * each of these is the *verb* in the heading above it.
 */

/* ══════════════════════════════════════════════ 01 · the shop-floor question */
export function ScreenScan({ scale }: { scale?: number }) {
  const { ref, live } = useOnScreen<HTMLDivElement>();
  const [caught, setCaught] = useState(false);

  useEffect(() => {
    if (!live) return setCaught(false);
    const t = setInterval(() => setCaught((c) => !c), 2600);
    return () => clearInterval(t);
  }, [live]);

  return (
    <div ref={ref}>
      <Device scale={scale}>
        <div className="relative flex h-full flex-col bg-black">
          {/* what the camera is looking at: a sleeve, close, out of focus */}
          <RetryImg
            src={src(COVERS.vandalist)}
            alt=""
            className="absolute inset-0 h-full w-full scale-125 object-cover opacity-40 blur-[2px]"
          />
          <div className="absolute inset-0 bg-black/45" />

          {/* the shutter: the only feedback a camera can give that needs no word */}
          <AnimatePresence>
            {caught && (
              <motion.div
                initial={{ opacity: 0.5 }}
                animate={{ opacity: 0 }}
                transition={{ duration: 0.26 }}
                className="pointer-events-none absolute inset-0 z-40 bg-paper"
              />
            )}
          </AnimatePresence>

          <div className="relative z-10 flex shrink-0 items-center gap-2 px-3 pb-10 pt-[58px]">
            <Round>
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                <path d="M3 3 L13 13 M13 3 L3 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </Round>
            {/* the destination, stated before anything is read */}
            <span className="flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-white/10 px-4 text-paper backdrop-blur-md">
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

          <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center px-6">
            <motion.div
              animate={{ backgroundColor: caught ? "rgba(245,243,238,0.14)" : "rgba(245,243,238,0)" }}
              transition={{ duration: 0.2 }}
              className="relative aspect-[9/5] w-full max-w-[300px] overflow-hidden"
            >
              {(
                [
                  "-top-px -left-px border-t border-l",
                  "-top-px -right-px border-t border-r",
                  "-bottom-px -left-px border-b border-l",
                  "-bottom-px -right-px border-b border-r",
                ] as const
              ).map((pos) => (
                <span key={pos} className={`absolute h-6 w-6 ${pos} ${caught ? "border-paper" : "border-paper/80"}`} />
              ))}
              <span className="absolute inset-x-4 top-1/2 h-px bg-paper/50" />
              {!caught && (
                <motion.span
                  className="absolute inset-x-0 h-[2px] bg-accent shadow-scan"
                  initial={{ top: "8%" }}
                  animate={{ top: ["8%", "92%", "8%"] }}
                  transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                />
              )}
            </motion.div>
            <p className="mt-5 text-center text-[13px] text-paper/70">
              Apunta al código de barras de la contraportada
            </p>
          </div>

          {/* the tray: a scan is a proposal, not a save */}
          <div className="relative z-20 shrink-0 px-3">
            <AnimatePresence>
              {caught && (
                <motion.div
                  initial={{ opacity: 0, y: 24, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ type: "spring", damping: 30, stiffness: 420 }}
                >
                  <TrayCard />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="relative z-10 shrink-0 px-3 pb-9 pt-8">
            <div className="flex items-center gap-2">
              <span className="flex h-12 flex-1 items-center justify-center rounded-control bg-white/10 text-[13px] font-medium text-paper backdrop-blur-md">
                Escribir el código
              </span>
              <span className="flex h-12 flex-[1.6] items-center justify-center truncate rounded-control bg-paper px-3 text-[13px] font-semibold text-ink">
                {caught ? "Añadir 1 a Mi Colección" : "Listo"}
              </span>
            </div>
          </div>
        </div>
      </Device>
    </div>
  );
}

/* ═══════════════════════════════════════════════════ 02 · the wishlist's exit */
export function ScreenWishlist({ scale }: { scale?: number }) {
  const { ref, live } = useOnScreen<HTMLDivElement>();
  const [got, setGot] = useState(false);

  useEffect(() => {
    if (!live) return setGot(false);
    const t = setInterval(() => setGot((g) => !g), 2800);
    return () => clearInterval(t);
  }, [live]);

  const wished = [COVERS.dune, COVERS.billie, COVERS.motomami, COVERS.arms];

  return (
    <div ref={ref}>
      <Device scale={scale}>
        <div className="flex h-full flex-col bg-surface">
          <ShelfHeader name="Lista de deseos" count={got ? 11 : 12} />

          <div className="min-h-0 flex-1 overflow-hidden px-4 pt-6">
            <div className="grid grid-cols-2 gap-x-4 gap-y-7">
              {wished.map((c, i) => (
                <motion.div key={c} layout className="relative" transition={{ duration: 0.5, ease: EASE }}>
                  <RetryImg
                    src={src(c)}
                    alt=""
                    className="aspect-square w-full rounded-[3px] object-cover"
                    style={i === 0 && got ? { opacity: 0.25 } : undefined}
                  />
                  {i === 0 && (
                    <span className="absolute bottom-1.5 right-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-ink/72 text-paper/90 backdrop-blur-xl">
                      <motion.svg
                        width="14" height="14" viewBox="0 0 14 14" fill="none"
                        animate={{ scale: got ? [1, 1.35, 1] : 1 }}
                        transition={{ duration: 0.45, ease: EASE }}
                      >
                        <path d="M2.5 7.4 L5.6 10.5 L11.5 3.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                      </motion.svg>
                    </span>
                  )}
                  <span className="mt-2 block truncate text-[13px] font-medium text-paper">
                    {i === 0 ? "Dune: Part Two" : i === 1 ? "Hit Me Hard And Soft" : i === 2 ? "Motomami" : "Brothers In Arms"}
                  </span>
                  <span className="block truncate text-[12px] text-content-muted">
                    {i === 0 ? "Hans Zimmer" : i === 1 ? "Billie Eilish" : i === 2 ? "Rosalía" : "Dire Straits"}
                  </span>
                </motion.div>
              ))}
            </div>
          </div>

          <TabBar />

          {/* the acknowledgement, with the undo the app really offers */}
          <AnimatePresence>
            {got && (
              <motion.div
                initial={{ opacity: 0, y: -14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.35 }}
                className="absolute inset-x-0 top-[58px] flex justify-center px-4"
              >
                <GotItToast />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </Device>
    </div>
  );
}

/* ═════════════════════════════════════════════════════════ 03 · who else has it */
export function ScreenClub({ scale }: { scale?: number }) {
  const { ref, live } = useOnScreen<HTMLDivElement>();
  return (
    <div ref={ref}>
      <Device scale={scale}>
        <div className="flex h-full flex-col bg-surface">
          <div className="shrink-0 px-5 pt-[70px]">
            <p className="text-[12px] uppercase tracking-[0.2em] text-content-muted">Comunidad</p>
            <h3 className="mt-3 text-[19px] leading-tight text-paper">
              Quién más tiene <span className="text-paper/50">Rumours</span>
            </h3>
          </div>

          <div className="min-h-0 flex-1 overflow-hidden px-5 pt-7">
            <Label>Amigos <span className="text-paper/50">2</span></Label>
            <div className="mt-4 space-y-3">
              <Row live={live} i={0}>
                <PersonRow {...BRUNO} />
              </Row>
            </div>

            <div className="mt-8">
              <Label>Racks <span className="text-paper/50">5</span></Label>
            </div>
            <div className="mt-4 space-y-3">
              <Row live={live} i={1}>
                <RackRow {...CARA_B} />
              </Row>
              <Row live={live} i={2}>
                <RackRow {...SOTANO} />
              </Row>
            </div>
          </div>

          <TabBar active={2} />
        </div>
      </Device>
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

function Label({ children }: { children: React.ReactNode }) {
  return (
    <h4 className="flex items-baseline gap-2 text-[15px] font-medium text-paper">{children}</h4>
  );
}

function Row({ children, live, i }: { children: React.ReactNode; live: boolean; i: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={live ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
      transition={{ duration: 0.55, delay: 0.1 * i, ease: EASE }}
      className="flex items-center gap-3.5 rounded-lg bg-fill-subtle p-3"
    >
      {children}
    </motion.div>
  );
}

function Face({ initials }: { initials: string }) {
  return (
    <span className="mono flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-paper/10 text-[12px] text-paper/70">
      {initials}
    </span>
  );
}

function Strip({ ids }: { ids: string[] }) {
  return (
    <span className="flex shrink-0 overflow-hidden rounded-[3px]">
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

/* ═══════════════════════════════════════ shared pieces: one drawing per thing
 *
 * The tray card of the scanner, the «Ya lo tengo» pill and the rows of «Quién
 * lo tiene» are drawn once, here, and used both by the three screens above and
 * by the fragments the landing floats over its photographs (F9). The landing
 * and the product cannot drift apart because there is nothing to drift: a
 * fragment only adds the glass around a piece and its own loop.
 */

/** the scanner's tray: a scan is a proposal, not a save. `overlay` sits over the sleeve. */
export function TrayCard({ overlay }: { overlay?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-lg bg-fill-strong px-3 py-2.5 backdrop-blur-2xl">
      <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-md">
        <RetryImg src={src(COVERS.vandalist)} alt="" className="h-full w-full object-cover" />
        {overlay}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium text-paper">The Vandalist</span>
        <span className="mt-0.5 block truncate text-[12px] text-paper/55">2024 · IL · LP · +4 ediciones</span>
      </span>
    </div>
  );
}

/** the acknowledgement «Ya lo tengo» leaves, with its undo. `tick` badges the sleeve. */
export function GotItToast({ tick }: { tick?: React.ReactNode }) {
  return (
    <span className="flex items-center gap-2.5 rounded-full bg-surface-pill py-1.5 pl-1.5 pr-3 shadow-pill">
      <span className="relative h-8 w-8 shrink-0">
        <RetryImg src={src(COVERS.dune)} alt="" className="h-8 w-8 rounded-full object-cover" />
        {tick && (
          <span className="absolute -bottom-1 -right-1 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-surface-pill text-accent">
            {tick}
          </span>
        )}
      </span>
      <span className="whitespace-nowrap text-[13px] text-paper">Dune → Mi Colección</span>
      {/* quiet: in a picture it must not look like something to press */}
      <span className="ml-1 text-[12px] text-paper/40">Deshacer</span>
    </span>
  );
}

const BRUNO = { initials: "BS", title: "Bruno Sáez", detail: "Lo tiene en Rarezas de mercadillo" };
const CARA_B = { ids: [COVERS.rumours, COVERS.etta, COVERS.zeppelin, COVERS.arms], title: "Cara B", detail: "Luci Arroyo · 17 discos" };
const SOTANO = { ids: [COVERS.pulp, COVERS.sunday, COVERS.demon, COVERS.estopa], title: "Sonido de sótano", detail: "Inés Camarena · 13 discos" };

/** a person who has the record */
export function PersonRow({ initials, title, detail }: { initials: string; title: string; detail: string }) {
  return (
    <>
      <Face initials={initials} />
      <Text title={title} detail={detail} />
    </>
  );
}

/** a rack it lives in. `covers` shows only the first few, where room is short. */
export function RackRow({ ids, title, detail, covers }: { ids: string[]; title: string; detail: string; covers?: number }) {
  return (
    <>
      <Strip ids={covers ? ids.slice(0, covers) : ids} />
      <Text title={title} detail={detail} />
    </>
  );
}

/* ── the fragments: a shared piece, the glass, and the loop ── */

function Glass({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      aria-hidden
      className={`rounded-lg bg-paper/12 shadow-popover ring-1 ring-paper/[0.08] backdrop-blur-xl ${className}`}
    >
      {children}
    </div>
  );
}

/** the tray card, with the red line still reading the sleeve */
export function FragmentScanResult() {
  const { ref, live } = useOnScreen<HTMLDivElement>();
  return (
    <div ref={ref} aria-hidden className="w-[var(--land-frag-w)] rounded-lg shadow-popover">
      <TrayCard
        overlay={
          <motion.span
            className="absolute inset-x-0 top-0 h-[2px] bg-accent shadow-scan"
            initial={{ y: 21 }}
            animate={live ? { y: [3, 39, 3] } : { y: 21 }}
            transition={live ? { duration: 2.2, repeat: Infinity, ease: "easeInOut" } : { duration: 0 }}
          />
        }
      />
    </div>
  );
}

/** the «Ya lo tengo» pill, with the tick in the accent */
export function FragmentGotIt() {
  const { ref, live } = useOnScreen<HTMLDivElement>();
  return (
    <div ref={ref} aria-hidden>
      <GotItToast
        tick={
          <motion.svg
            width="12" height="12" viewBox="0 0 14 14" fill="none"
            animate={live ? { scale: [1, 1.35, 1] } : { scale: 1 }}
            transition={live ? { duration: 0.45, ease: EASE, repeat: Infinity, repeatDelay: 2.4 } : { duration: 0 }}
          >
            <path d="M2.5 7.4 L5.6 10.5 L11.5 3.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </motion.svg>
        }
      />
    </div>
  );
}

/** «Quién lo tiene»: a friend first, then a rack, as the community screen orders them */
export function FragmentWhoHasIt({ className = "" }: { className?: string }) {
  return (
    <Glass className={`space-y-1 p-2 ${className}`}>
      <div className="flex items-center gap-3 p-1.5">
        <PersonRow {...BRUNO} />
      </div>
      <div className="flex items-center gap-3 p-1.5">
        <RackRow {...CARA_B} covers={2} />
      </div>
    </Glass>
  );
}

/** a rack, as a chip */
export function FragmentRackChip() {
  return (
    <Glass className="inline-flex items-center gap-3 py-2 pl-2 pr-4">
      <RackRow {...SOTANO} covers={3} />
    </Glass>
  );
}
