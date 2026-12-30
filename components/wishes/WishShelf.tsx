"use client";

import { AnimatePresence, motion } from "framer-motion";
import dynamic from "next/dynamic";
import { type CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import CoverGlow from "@/components/CoverGlow";
import { RecordSpecsContent } from "@/components/RecordSpecsCard";
import type { Arrival, VinylShelfHandle } from "@/components/VinylShelf3D";
import Tracklist from "@/components/mobile/Tracklist";
import ArtistCard from "@/components/record/ArtistCard";
import { DISC_AT, ShelfDisc } from "@/components/record/Disc";
import { useDiscsAhead } from "@/hooks/useDiscsAhead";
import RecordPanel, { PANEL } from "@/components/record/RecordPanel";
import RecordThreads from "@/components/record/RecordThreads";
import DiscBar, { DiscPill } from "@/components/shelf/DiscBar";
import NowPlaying from "@/components/shelf/NowPlaying";
import Transport from "@/components/shelf/Transport";
import Card from "@/components/ui/Card";
import Loading from "@/components/ui/Loading";
import { cleanArtist } from "@/lib/artist";
import { coverFor } from "@/lib/cover";
import { countryLabel, genreLabel } from "@/lib/doors";
import { publicUrl } from "@/lib/platform";
import { usePlaybackContext } from "@/lib/playback-context";
import { artistText, labelText } from "@/lib/record-text";
import { recordIdOf } from "@/lib/track-sound";
import type { Vinyl } from "@/lib/types";
import { useCopyName } from "./WishSheet";
import type { WishDeeds } from "./useWishDeeds";

// el motor pesa: se baja cuando la cabecera ya se lee
const VinylShelf3D = dynamic(() => import("@/components/VinylShelf3D"), { ssr: false, loading: () => <ShelfWait /> });
const VinylEditOverlay = dynamic(() => import("@/components/VinylEditOverlay"), { ssr: false });
const CoverPicker = dynamic(() => import("@/components/record/CoverPicker"), { ssr: false });
const ShareSheet = dynamic(() => import("@/components/ShareSheet"), { ssr: false });
const AnyRecordSheet = dynamic(() => import("@/components/record/AnyRecordSheet"), { ssr: false });

export const ShelfWait = () => (
  <div className="flex h-full w-full items-center justify-center bg-ink">
    <Loading size={44} label="Cargando la estantería" />
  </div>
);

/**
 * La misma espera, puesta delante del lienzo hasta que pinta: que se vaya es la
 * señal de que ya hay estantería que enseñar.
 */
function UntilDrawn({ onDrawn }: { onDrawn: () => void }) {
  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      // en desarrollo React la quita y la pone una vez de prueba: eso no cuenta
      setTimeout(() => here.current || onDrawn());
    };
  }, [onDrawn]);
  return <ShelfWait />;
}

/** lo que tarda la funda en ponerse de cara (el mismo tiempo que en la app) */
const OPEN_MS = 1600;
/** al pasar de disco, el sitio del vinilo que asoma se guarda un momento: si no, todo iría y volvería */
const PEEK_MS = 1500;

type ShelfProps = {
  deeds: WishDeeds;
  /** el disco en el que se quedó */
  start: number;
  onAt: (i: number) => void;
  onUnavailable: () => void;
  /** la presentación trae los discos a su sitio */
  arrival: Arrival;
  /** la estantería ya ha pintado algo */
  onDrawn: () => void;
};

/** La pila del teléfono, que se pasa con el dedo. Al tocar una funda sale su ficha. */
export function WishPile({ deeds, start, onAt, onUnavailable, arrival, onDrawn }: ShelfProps) {
  const { vinyls } = deeds;
  const shelf = useRef<VinylShelfHandle | null>(null);
  const [active, setActive] = useState(start);
  const resume = useRef(start);
  const settle = useCallback(
    (v: Vinyl) => {
      const i = vinyls.indexOf(v);
      if (i < 0) return;
      // la estantería arranca siempre en el primero: se la lleva a donde estaba
      if (resume.current > 0) {
        shelf.current?.goTo(resume.current);
        resume.current = 0;
        return;
      }
      setActive(i);
      onAt(i);
    },
    [vinyls, onAt],
  );
  const front = vinyls[active];
  useDiscsAhead(front, vinyls);
  const name = `${front.title}, de ${artistText(front.artist)}`;

  return (
    <div className="absolute inset-0">
      <VinylShelf3D
        handleRef={shelf}
        vertical
        vinilos={vinyls}
        onOpen={deeds.setOpen}
        onActiveChange={settle}
        onUnavailable={onUnavailable}
        arrival={arrival}
        fallback={<UntilDrawn onDrawn={onDrawn} />}
      />
      <p className="sr-only" aria-live="polite">{`${active + 1} de ${vinyls.length}: ${name}`}</p>
      <div aria-hidden className="scrim-top pointer-events-none absolute inset-x-0 top-0 h-[36dvh]" />
      {/* con el dedo se toca la funda; esto es para quien va con teclado o lector */}
      <button
        onClick={() => deeds.setOpen(front)}
        className="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:bottom-28 focus-visible:left-1/2 focus-visible:z-20 focus-visible:-translate-x-1/2 focus-visible:rounded-full focus-visible:bg-paper focus-visible:px-4 focus-visible:py-2 focus-visible:text-sub focus-visible:text-ink"
      >
        Ver {name}
      </button>
    </div>
  );
}

/**
 * La estantería de escritorio, con un disco abierto como en la app: de cara, el
 * vinilo asomando, los datos a los lados, su barra debajo, la ficha en media
 * ventana y los mandos al pie. Si solo hay un disco ya está de cara: de canto
 * sería una raya en mitad de la pantalla.
 */
export default function WishShelf({ deeds, start, onAt, onUnavailable, arrival, onDrawn }: ShelfProps) {
  const { vinyls, open, setOpen } = deeds;
  const audio = usePlaybackContext();
  const { nowPlaying, playing } = audio;
  const soundingId = nowPlaying ? recordIdOf(nowPlaying.id) : null;

  const shelf = useRef<VinylShelfHandle | null>(null);
  const [active, setActive] = useState(start);
  const [travel, setTravel] = useState(0);
  const [ready, setReady] = useState(false);
  const [discShown, setDiscShown] = useState(false);
  const [specs, setSpecs] = useState(false);
  const [discOut, setDiscOut] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [menuAt, setMenuAt] = useState<"cover" | "bar" | null>(null);
  const barMenu = useRef<HTMLButtonElement>(null);
  const [picking, setPicking] = useState<Vinyl | null>(null);
  /** un disco de un rack ajeno, abierto desde la ficha */
  const [passing, setPassing] = useState<Vinyl | null>(null);
  const front = vinyls[active];
  useDiscsAhead(front, vinyls);
  const alone = vinyls.length === 1;
  const isOpen = Boolean(open);
  const real = Boolean(open && deeds.real(front));
  const shifted = specs && isOpen && real;
  const pulled = discOut && !shifted;

  /* ------------------------------------------------ dónde está la funda -- */
  const [half, setHalf] = useState(0);
  const [peek, setPeek] = useState(0);
  const peekGone = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onPeek = useCallback((share: number) => {
    clearTimeout(peekGone.current);
    if (share) setPeek(share);
    else peekGone.current = setTimeout(() => setPeek(0), PEEK_MS);
  }, []);
  useEffect(() => () => clearTimeout(peekGone.current), []);
  const out = Math.round(half * peek);
  const room = (typeof window === "undefined" ? 0 : window.innerWidth) / 2 - half;
  const lean = pulled ? Math.min(half * 1.28, (room - 28) * 2) / 2 : out / 2;
  // sin sitio para leer «Sony Music» en una línea, mejor sin columna
  const tight = { left: room - 40 - lean < 130, right: room - 40 - (out - lean) < 130 };

  /* ------------------------------------------------------ pasar y abrir -- */
  const resume = useRef(start);
  const settle = useCallback(
    (v: Vinyl) => {
      const i = vinyls.indexOf(v);
      if (i < 0) return;
      if (alone) {
        shelf.current?.open(0, true);
        setOpen(v);
        return;
      }
      if (resume.current > 0) {
        shelf.current?.goTo(resume.current);
        resume.current = 0;
        return;
      }
      setActive(i);
      onAt(i);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vinyls, onAt, alone],
  );
  const pick = useCallback(
    (v: Vinyl) => {
      const i = vinyls.indexOf(v);
      if (i < 0) return;
      setTravel(shelf.current?.open(i) ?? 0);
      setActive(i);
      setOpen(v);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [vinyls],
  );
  // con uno de cara, el abierto es siempre el del centro
  useEffect(() => {
    if (open && open.id !== vinyls[active].id) setOpen(vinyls[active]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  useEffect(() => {
    setDiscOut(false);
    setMenuAt(null);
  }, [active, shifted, isOpen]);
  useEffect(() => {
    if (!isOpen) {
      setDiscShown(false);
      return setReady(false);
    }
    const disc = setTimeout(() => setDiscShown(true), DISC_AT + travel);
    const t = setTimeout(() => setReady(true), OPEN_MS + travel);
    return () => {
      clearTimeout(disc);
      clearTimeout(t);
    };
  }, [isOpen, travel]);

  /** abierto con el teclado: el foco va a los botones y, al cerrar, vuelve al título */
  const byKey = useRef(false);
  const [wasOpen, setWasOpen] = useState(false);
  const close = () => {
    if (alone) return;
    setWasOpen(true);
    setSpecs(false);
    shelf.current?.close();
    setOpen(null);
  };

  /* -------------------------------------------------------------- sonido -- */
  // en pausa y se sigue pasando: el botón vuelve a ser del que se tiene delante
  useEffect(() => {
    if (nowPlaying && !playing && !audio.loading && audio.pausedByUser && soundingId !== front.id) audio.stop();
  }, [front, nowPlaying, playing, soundingId, audio]);
  const elsewhere = Boolean(nowPlaying) && soundingId !== front.id;
  // un salto mueve la estantería y el sonido, que un momento no coinciden
  const [apart, setApart] = useState(false);
  useEffect(() => {
    if (!elsewhere) return setApart(false);
    const t = setTimeout(() => setApart(true), 500);
    return () => clearTimeout(t);
  }, [elsewhere]);
  const skip = (dir: 1 | -1) => {
    const n = vinyls.length;
    const from = soundingId ? vinyls.findIndex((v) => v.id === soundingId) : active;
    for (let step = 1; step <= n; step++) {
      const i = (((from + dir * step) % n) + n) % n;
      if (!audio.canPlay(vinyls[i])) continue;
      shelf.current?.goTo(i);
      audio.play(vinyls[i]);
      return;
    }
  };
  const silent = !vinyls.some(audio.canPlay);

  /* ------------------------------------------------------------- teclado -- */
  const keys = useRef((_e: KeyboardEvent) => {});
  keys.current = (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || document.body.dataset.sheetOpen) return;
    const on = e.target as HTMLElement;
    if (on.matches("input,textarea,select,[contenteditable]")) return;
    if (e.key === "Escape" && isOpen) {
      if (menuAt) return;
      if (shifted) setSpecs(false);
      else close();
    } else if (e.key === "ArrowRight" && isOpen) shelf.current?.next();
    else if (e.key === "ArrowLeft" && isOpen) shelf.current?.prev();
    else if (e.code === "Space" && !on.matches("a:focus-visible,button:focus-visible")) {
      e.preventDefault();
      if (nowPlaying && soundingId === front.id) audio.toggleCurrent();
      else audio.toggle(front);
    }
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const artist = artistText(front.artist);
  const name = `${front.title}, de ${artist}`;
  const left = [
    { label: "Año", value: front.year || null },
    { label: "Género", value: genreLabel(front.genre) },
  ];
  const right = [
    { label: "Sello", value: labelText(front.label) },
    { label: "País", value: countryLabel(front.country) },
    { label: "Canciones", value: open?.tracklist.length || null },
  ];
  const place = deeds.placeOf(front);
  const sideDelay = 0.95 + travel / 1000;
  const slide = shifted ? `translateX(calc(${PANEL} / -2))` : undefined;

  return (
    <div
      className="absolute inset-0 overflow-hidden"
      style={(half ? { "--cover-half": `${Math.round(half)}px`, "--disc-peek": `${out}px` } : {}) as CSSProperties}
    >
      <CoverGlow vinyl={open} />
      <div
        className="absolute inset-0 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
        style={{ transform: slide }}
      >
        <div className="shelf-pair absolute inset-0" data-open={isOpen || undefined} data-out={(isOpen && pulled) || undefined}>
          <div className="shelf-canvas absolute inset-0">
            <VinylShelf3D
              handleRef={shelf}
              vinilos={vinyls}
              onOpen={pick}
              onActiveChange={settle}
              onCoverHalfWidth={setHalf}
              onUnavailable={onUnavailable}
              arrival={arrival}
              fallback={<UntilDrawn onDrawn={onDrawn} />}
            />
          </div>

          {/* cualquier sitio de fuera cierra, como en la app */}
          {isOpen && !alone && <div aria-hidden className="absolute inset-0 z-10" onClick={() => !menuAt && close()} />}

          <AnimatePresence>
            {open && open.discogsId && (
              <ShelfDisc
                shown={discShown}
                key={`disc-${open.id}`}
                discogsId={open.discogsId}
                cover={coverFor(open)}
                title={open.title}
                artist={cleanArtist(open.artist)}
                out={pulled}
                onToggle={() => setDiscOut((v) => !v)}
                onPeek={onPeek}
              />
            )}
          </AnimatePresence>

          <AnimatePresence>
            {open && (
              <motion.div
                key="sides"
                initial={{ opacity: 0 }}
                animate={{ opacity: shifted ? 0 : 1, transition: { duration: shifted ? 0.2 : 0.4, delay: shifted ? 0 : ready ? 0.2 : sideDelay } }}
                exit={{ opacity: 0, transition: { duration: 0.18 } }}
                className="pointer-events-none absolute inset-0 z-10"
              >
                <div data-wish="late">
                  <Facts side="left" facts={left} hidden={tight.left} />
                  <Facts side="right" facts={right} hidden={tight.right || pulled} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {open && ready && (
            <>
              <DiscBar
                specs={real ? { open: specs, onToggle: () => setSpecs((v) => !v) } : null}
                onShare={real ? () => setSharing(true) : undefined}
                menu={
                  real && !deeds.guest && !deeds.mine
                    ? {
                        button: barMenu,
                        open: menuAt === "bar",
                        onToggle: () => setMenuAt((at) => (at === "bar" ? null : "bar")),
                        label: `Opciones de ${front.title}`,
                      }
                    : undefined
                }
                onClose={alone ? undefined : close}
                closeRef={(el) => {
                  if (byKey.current) el?.focus({ preventScroll: true });
                }}
              >
                <CopyPill key={front.id} vinyl={front} />
                {real && !deeds.mine && (
                  <DiscPill onClick={() => deeds.want(front)} disabled={place !== null}>
                    {place === "wished" ? "En tus deseos" : place === "owned" ? "Ya lo tienes" : WANT}
                  </DiscPill>
                )}
              </DiscBar>
              {real && !deeds.guest && !deeds.mine && (
                <VinylEditOverlay
                  vinyl={open}
                  menuAt={menuAt}
                  onMenu={setMenuAt}
                  barButton={barMenu}
                  collections={deeds.record.collections}
                  activeCollectionId=""
                  coverOf={deeds.record.coverOf}
                  onAddTo={(id) => void deeds.record.onAddTo(id, open)}
                  onRemoveFrom={(id) => deeds.record.onRemoveFromList(id, open)}
                  onCreateList={deeds.record.onCreateList}
                  onDelete={() => deeds.record.onDelete(open)}
                  onCover={() => setPicking(open)}
                />
              )}
            </>
          )}
        </div>
      </div>

      <AnimatePresence>
        {open ? (
          <motion.div
            key={`open-${front.id}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.4, delay: ready ? 0.1 : sideDelay } }}
            exit={{ opacity: 0, transition: { duration: 0.18 } }}
            className="pointer-events-none absolute inset-0 z-10"
          >
            <div
              className="absolute inset-x-0 px-6 text-center transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{
                top: "calc(50% - var(--cover-half, 21vw) - 16px)",
                transform: `translate(${shifted ? `calc(${PANEL} / -2)` : "0px"}, -100%)`,
              }}
            >
              <div data-wish="late" className="mx-auto" style={{ maxWidth: shifted ? `calc(100vw - ${PANEL} - 3rem)` : "44vw" }}>
                <h2 className="truncate text-2xl font-medium leading-tight md:text-3xl md:leading-tight">{front.title}</h2>
                <p className="mt-1 truncate text-sub text-content-secondary">{artist}</p>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="front"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.4, delay: wasOpen ? 1.2 : 0 } }}
            exit={{ opacity: 0, transition: { duration: 0.18 } }}
            className="pointer-events-none absolute inset-x-0 top-[18%] z-10 flex justify-center px-6"
          >
            <button
              data-wish="late"
              ref={(el) => {
                if (!el || !byKey.current) return;
                byKey.current = false;
                el.focus({ preventScroll: true });
              }}
              onClick={(e) => {
                // sin ratón de por medio, el clic no lleva cuenta
                byKey.current = e.detail === 0;
                pick(front);
              }}
              aria-label={`Ver ${name}`}
              className="pointer-events-auto max-w-full text-center"
            >
              {front.year > 0 && <span className="label block text-paper/50">{front.year}</span>}
              <span className="mt-2 block text-4xl font-medium leading-none md:text-5xl md:leading-none [text-wrap:balance]">
                {front.title}
              </span>
              <span className="mt-2 block text-sub text-content-secondary">{artist}</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <p className="sr-only" aria-live="polite">{`${active + 1} de ${vinyls.length}: ${name}`}</p>

      <div
        aria-hidden
        className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-ink via-ink/60 to-transparent ${open ? "h-20" : "h-48"}`}
      />
      {!silent && (
        <div data-wish="late" className="pointer-events-none absolute inset-0 z-20">
          <Transport
            left={shifted ? `calc(50% - ${PANEL} / 2)` : "50%"}
            playing={playing}
            disabled={!nowPlaying && !audio.canPlay(front)}
            onToggle={() => (nowPlaying ? audio.toggleCurrent() : audio.toggle(front))}
            onPrev={() => skip(-1)}
            onNext={() => skip(1)}
            elsewhere={apart}
            front={front}
            onPlayFront={() => audio.play(front)}
          />
        </div>
      )}
      {!shifted && (
        <NowPlaying
          onClick={() => {
            const i = vinyls.findIndex((v) => v.id === soundingId);
            if (i >= 0) shelf.current?.goTo(i);
          }}
        />
      )}

      <AnimatePresence>
        {shifted && open && (
          <RecordPanel key={`specs-${open.id}`} label="Ficha del disco: canciones y edición" onClose={() => setSpecs(false)}>
            <div className="space-y-2.5">
              <ArtistCard artist={open.artist} discogsId={open.discogsId} cover={coverFor(open)} owned={0} />
              <Card>
                <RecordThreads source={open} onOpen={setPassing} />
              </Card>
              <Tracklist vinyl={open} spread />
              <RecordSpecsContent discogsId={open.discogsId} open />
            </div>
          </RecordPanel>
        )}
      </AnimatePresence>

      {passing && <AnyRecordSheet vinyl={passing} onClose={() => setPassing(null)} />}
      {picking && (
        <CoverPicker
          open
          onClose={() => setPicking(null)}
          vinyl={picking}
          onChoose={(cover) => deeds.record.onChangeCover?.(picking, cover)}
        />
      )}
      {open && real && (
        <ShareSheet
          key={`share-${open.id}`}
          open={sharing}
          onClose={() => setSharing(false)}
          image={`/api/share/record?slug=${encodeURIComponent(open.id)}`}
          link={publicUrl(`/disco/${open.id}`)}
          title={`${open.title} — ${open.artist}`}
          filename={`${open.id}.png`}
          thing={{ subject: { releaseId: open.id }, title: open.title, subtitle: cleanArtist(open.artist), cover: coverFor(open) }}
        />
      )}
    </div>
  );
}

export const WANT = "Yo también lo quiero";

function CopyPill({ vinyl }: { vinyl: Vinyl }) {
  const { says, run } = useCopyName(vinyl);
  return (
    <DiscPill onClick={run}>
      <span aria-live="polite">{says}</span>
    </DiscPill>
  );
}

/** los datos junto a la funda; el que no se sabe no sale */
function Facts({
  side,
  facts,
  hidden,
}: {
  side: "left" | "right";
  facts: { label: string; value: string | number | null | undefined }[];
  hidden: boolean;
}) {
  const gap = "calc(50% + var(--cover-half, 21vw) + 32px)";
  return (
    <div
      className={`absolute top-[42%] -translate-y-1/2 ${side === "left" ? "left-6 text-right" : "right-6"}`}
      style={side === "left" ? { right: gap } : { left: gap }}
    >
      <dl data-side={side} className={`shelf-side space-y-3.5 ${hidden ? "invisible opacity-0" : ""}`}>
        {facts
          .filter((f) => f.value)
          .map((f) => (
            <div key={f.label}>
              <dt className="label text-paper/50">{f.label}</dt>
              <dd className="mt-0.5 text-sub text-content-secondary [overflow-wrap:anywhere]">{f.value}</dd>
            </div>
          ))}
      </dl>
    </div>
  );
}
