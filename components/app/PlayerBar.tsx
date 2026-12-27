"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import RetryImg from "@/components/ui/RetryImg";
import Sheet, { SheetRow } from "@/components/ui/Sheet";
import { Spinner } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { SleeveWithDisc } from "@/components/record/Disc";
import { useCatalogueSave } from "@/hooks/useCatalogueSave";
import { useDevice } from "@/hooks/useDevice";
import { useEntryGate, useIsVisitor } from "@/hooks/useSession";
import { cleanArtist } from "@/lib/artist";
import { isCatalogueSound, itemOfSound } from "@/lib/catalogue-sound";
import { findWishlist } from "@/lib/collections";
import { coverFor } from "@/lib/cover";
import { usePlaybackContext } from "@/lib/playback-context";
import { askRecord, useRecordLayers } from "@/lib/record-layer";
import { LIBRARY_EVENT } from "@/lib/site";
import { recordIdOf } from "@/lib/track-sound";
import type { Vinyl } from "@/lib/types";

/**
 * Lo que suena, y la misma barra en todas partes.
 *
 * Se pulse el play donde se pulse (Actividad, Explorar, un rack, una canción
 * suelta), se ve esta: el disco a la izquierda, el mando y el recorrido en el
 * centro, y a la derecha los tres puntos con lo que se puede hacer con él. En
 * el teléfono, el recorrido es el filo de arriba.
 *
 * `className` la coloca: fija al pie (MiniPlayer), o al final de una pantalla
 * que lo tapa todo (la ficha de un disco, el buscador).
 */
export default function PlayerBar({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  const { nowPlaying } = usePlaybackContext();
  const still = useReducedMotion() === true;
  return (
    <AnimatePresence initial={false}>
      {nowPlaying && (
        <motion.section
          key="player"
          aria-label="Reproductor"
          initial={still ? { opacity: 0 } : { opacity: 0, transform: "translateY(100%)" }}
          animate={still ? { opacity: 1 } : { opacity: 1, transform: "translateY(0%)" }}
          exit={{
            opacity: 0,
            ...(still ? {} : { transform: "translateY(100%)" }),
            transition: { duration: 0.18, ease: [0.23, 1, 0.32, 1] },
          }}
          transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
          className={`player overflow-hidden border-t border-line bg-ink/92 backdrop-blur-xl ${className}`}
          style={style}
        >
          <Inside sound={nowPlaying} />
        </motion.section>
      )}
    </AnimatePresence>
  );
}

function Inside({ sound }: { sound: Vinyl }) {
  const { playing, loading, toggleCurrent, stop } = usePlaybackContext();
  const { top } = useRecordLayers();
  const { at, of, seek } = useClock();
  const [menu, setMenu] = useState({ open: false, n: 0 });
  const dots = useRef<HTMLButtonElement>(null);

  const cover = coverFor(sound);
  const artist = cleanArtist(sound.artist);
  // de una canción suelta, también de qué disco es
  const from = sound.album && sound.album !== sound.title ? `${artist} · ${sound.album}` : artist;
  /** su ficha ya está delante: abrirla otra vez no lleva a ningún sitio */
  const here = top === recordIdOf(sound.id);
  const catalogue = isCatalogueSound(sound);

  return (
    <>
      <div aria-hidden className="player-light pointer-events-none absolute inset-y-0 left-0 w-1/2 overflow-hidden">
        <RetryImg src={cover} alt="" className="h-full w-full scale-150 object-cover blur-2xl" />
      </div>
      {/* el recorrido, en el teléfono */}
      <span aria-hidden className="absolute inset-x-0 top-0 h-[2px] sm:hidden">
        <Fill at={at} of={of} />
      </span>

      <div className="relative flex h-[var(--player-bar)] items-center gap-3 px-4 sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,22rem)_minmax(0,1fr)] sm:gap-6 sm:px-gutter">
        <button
          type="button"
          onClick={() => askRecord(sound)}
          disabled={here}
          aria-label={`Ver ${sound.album ?? sound.title}`}
          className="pressable flex min-w-0 flex-1 items-center gap-3 text-left disabled:pointer-events-none"
        >
          <span className="player-sleeve block shrink-0">
            <SleeveWithDisc
              discogsId={sound.discogsId}
              album={catalogue}
              cover={cover}
              title={sound.album ?? sound.title}
              artist={sound.artist}
              playing={playing}
            >
              <RetryImg src={cover} alt="" className="aspect-square w-full rounded-sleeve bg-fill object-cover" />
            </SleeveWithDisc>
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sub font-medium text-paper">{sound.title}</span>
            <span className="block truncate text-caption text-content-secondary">{from}</span>
          </span>
        </button>

        <div className="order-last flex shrink-0 items-center gap-3 sm:order-none sm:min-w-0 sm:shrink">
          <button
            type="button"
            onClick={toggleCurrent}
            aria-label={playing ? `Pausar ${sound.title}` : `Reproducir ${sound.title}`}
            className="pressable hit flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-fill-strong text-paper transition-colors hover:bg-paper/20"
          >
            {loading ? (
              <Spinner size={15} />
            ) : (
              <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
                {playing ? (
                  <path d="M3 2h3v10H3zM8 2h3v10H8z" />
                ) : (
                  <path d="M3.5 2 12 7l-8.5 5z" />
                )}
              </svg>
            )}
          </button>
          <div className="hidden min-w-0 flex-1 items-center gap-3 text-caption tabular-nums text-content-muted sm:flex">
            <span className="w-8 text-right">{clock(at)}</span>
            <span className="player-track relative h-[3px] min-w-0 flex-1 rounded-full bg-fill-strong">
              <span className="absolute inset-0 overflow-hidden rounded-full">
                <Fill at={at} of={of} />
              </span>
              <input
                type="range"
                min={0}
                max={of || 30}
                step={0.1}
                value={at}
                disabled={!of}
                onChange={(e) => seek(Number(e.target.value))}
                aria-label="Recorrido"
                aria-valuetext={`${clock(at)} de ${clock(of)}`}
                className="absolute inset-x-0 -inset-y-3 h-auto w-full cursor-pointer opacity-0 disabled:cursor-default"
              />
            </span>
            <span className="w-8">{of ? clock(of) : ""}</span>
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-1">
          <button
            type="button"
            ref={dots}
            onClick={() => setMenu((m) => (m.open ? { ...m, open: false } : { open: true, n: m.n + 1 }))}
            aria-expanded={menu.open}
            aria-label={`Más opciones de ${sound.album ?? sound.title}`}
            aria-haspopup={"true"}
            className="pressable hit flex h-9 w-9 items-center justify-center rounded-full text-content-secondary transition-colors hover:text-paper"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
              <circle cx="3" cy="8" r="1.35" />
              <circle cx="8" cy="8" r="1.35" />
              <circle cx="13" cy="8" r="1.35" />
            </svg>
          </button>
          {/* en el teléfono va dentro de los tres puntos */}
          <button
            type="button"
            onClick={stop}
            aria-label="Dejar de escuchar"
            className="pressable hit -mr-2 hidden h-9 w-9 items-center justify-center rounded-full text-content-secondary transition-colors hover:text-paper sm:flex"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
              <path d="M3 3 L11 11 M11 3 L3 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>

      {/* se monta al pedirlo: necesita tu biblioteca, y escuchar algo no es
          motivo para pedirla */}
      {menu.n > 0 && (
        <SoundMenu
          key={menu.n}
          sound={sound}
          open={menu.open}
          anchor={dots}
          here={here}
          onClose={() => setMenu((m) => ({ ...m, open: false }))}
          onStop={stop}
        />
      )}
    </>
  );
}

/** Los tres puntos: solo lo que se puede hacer con este disco ahora. */
function SoundMenu({
  sound,
  open,
  anchor,
  here,
  onClose,
  onStop,
}: {
  sound: Vinyl;
  open: boolean;
  anchor: React.RefObject<HTMLButtonElement | null>;
  here: boolean;
  onClose: () => void;
  onStop: () => void;
}) {
  const { lib, collections, mine, save, wish } = useCatalogueSave();
  const visitor = useIsVisitor();
  const gate = useEntryGate();
  const toast = useToast();
  const { isPhone } = useDevice();

  const id = recordIdOf(sound.id);
  const title = sound.album ?? sound.title;
  const catalogue = isCatalogueSound(sound);
  const known = visitor
    ? undefined
    : lib.releases.find((v) => v.id === id || Boolean(sound.discogsId && v.discogsId === sound.discogsId));
  const wishlist = findWishlist(collections);
  const wished = Boolean(known && wishlist?.vinylIds.includes(known.id));
  const owned = Boolean(known) && !wished;

  const put = async (where: "mine" | "wishlist") => {
    onClose();
    if (gate()) return;
    const list = where === "mine" ? mine : wishlist;
    if (!list) return;
    if (catalogue && !known) {
      const done = where === "mine" ? await save(itemOfSound(sound)) : await wish(itemOfSound(sound));
      if (!done) return;
    } else {
      const record = known ?? { ...sound, id, title };
      if (!(await lib.saveToList(record, list.id))) return;
      toast.show(`${title} → ${list.name}`, { media: { src: coverFor(sound) } });
    }
    // la pantalla de detrás lleva su propia cuenta de lo que tienes
    window.dispatchEvent(new CustomEvent(LIBRARY_EVENT));
  };

  const rows = (
    <>
        {!owned && <SheetRow label="Añadir a mi colección" onClick={() => void put("mine")} />}
        {!owned && !wished && <SheetRow label="Añadir a mis deseos" onClick={() => void put("wishlist")} />}
        {!here && (
          <SheetRow
            label="Ver el disco"
            detail={owned ? "En tu colección" : wished ? "En tus deseos" : undefined}
            onClick={() => {
              onClose();
              askRecord(sound);
            }}
          />
        )}
        <SheetRow
          label="Dejar de escuchar"
          onClick={() => {
            onClose();
            onStop();
          }}
        />
    </>
  );
  // en el teléfono, la hoja de siempre; con ratón, encima de los tres puntos
  return isPhone ? (
    <Sheet open={open} onClose={onClose} title={title} subtitle={cleanArtist(sound.artist)} size="auto">
      <div className="py-2">{rows}</div>
    </Sheet>
  ) : (
    <Popover open={open} onClose={onClose} anchor={anchor} label={`Opciones de ${title}`}>
      {rows}
    </Popover>
  );
}

/** El menú, saliendo de su botón hacia arriba. */
function Popover({
  open,
  onClose,
  anchor,
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  anchor: React.RefObject<HTMLButtonElement | null>;
  label: string;
  children: React.ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const button = anchor.current;
    box.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    const outside = (e: PointerEvent) => {
      const at = e.target as Node;
      if (!box.current?.contains(at) && !button?.contains(at)) close.current();
    };
    // antes que nadie: con una ficha debajo, Escape cierra solo el menú
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close.current();
      button?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open, anchor]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={box}
          role="group"
          aria-label={label}
          initial={{ opacity: 0, transform: "scale(0.97)" }}
          animate={{ opacity: 1, transform: "scale(1)" }}
          exit={{ opacity: 0, transform: "scale(0.98)", transition: { duration: 0.1 } }}
          transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
          className="fixed bottom-[calc(var(--player-bar)+0.5rem)] right-gutter z-[76] w-72 origin-bottom-right rounded-lg bg-surface-overlay py-2 shadow-popover outline-none ring-1 ring-inset ring-paper/[0.06]"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** cada cuánto se mira por dónde va; la línea llega hasta el siguiente sola */
const TICK = 250;

function Fill({ at, of }: { at: number; of: number }) {
  return (
    <span
      className="player-fill block h-full origin-left bg-paper"
      style={{ transform: `scaleX(${of ? Math.min(1, at / of) : 0})`, transitionDuration: at ? `${TICK}ms` : "0ms" }}
    />
  );
}

/** por dónde va lo que suena */
function useClock() {
  const { nowPlaying, playing, clock: read, seek: go } = usePlaybackContext();
  const [time, setTime] = useState({ at: 0, of: 0 });
  useEffect(() => {
    const look = () => setTime(read());
    look();
    if (!playing) return;
    const every = setInterval(look, TICK);
    return () => clearInterval(every);
  }, [nowPlaying?.id, playing, read]);
  return {
    ...time,
    seek: (to: number) => {
      go(to);
      setTime((t) => ({ ...t, at: to }));
    },
  };
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
