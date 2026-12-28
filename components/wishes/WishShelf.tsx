"use client";

import { AnimatePresence, motion } from "framer-motion";
import dynamic from "next/dynamic";
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { VinylShelfHandle } from "@/components/VinylShelf3D";
import Button from "@/components/ui/Button";
import Loading from "@/components/ui/Loading";
import { artistText } from "@/lib/record-text";
import type { Vinyl } from "@/lib/types";
import type { SharedRecord } from "@/lib/wish-link";
import { MakeYours } from "./MakeYours";
import { CopyName, factsOf } from "./WishSheet";
import { sleeveOf } from "./sleeve";

// el motor pesa: se baja cuando la cabecera ya se lee
const VinylShelf3D = dynamic(() => import("@/components/VinylShelf3D"), { ssr: false, loading: () => <ShelfWait /> });

export const ShelfWait = () => (
  <div className="flex h-full w-full items-center justify-center bg-ink">
    <Loading size={44} label="Cargando la estantería" />
  </div>
);

/** lo que tarda la funda en ponerse de cara (el mismo tiempo que en la app) */
const OPEN_MS = 1600;

/** Lo que pide la estantería. Lo que el enlace no cuenta va en neutro, y nada de ello se enseña. */
const asVinyl = (r: SharedRecord, i: number): Vinyl => ({
  id: `deseo-${i}`,
  title: r.title,
  artist: artistText(r.artist),
  cover: sleeveOf(r),
  palette: ["#888", "#666", "#444", "#222", "#000"],
  year: r.year ?? 0,
  genre: "",
  label: "",
  country: "",
  discogsId: null,
  previewUrl: null,
  tracklist: [],
});

/**
 * La estantería de la app, para mirar: la pila que se pasa con el dedo en el
 * teléfono y la fila de fundas en el resto.
 *
 * Al tocar un disco, en el teléfono sale su ficha, y en el escritorio viene al
 * centro y se pone de cara, con sus datos a los lados. Si solo hay uno, ya está
 * de cara: de canto sería una raya en mitad de la pantalla.
 */
export default function WishShelf({
  records,
  phone,
  start,
  onAt,
  onShow,
  onUnavailable,
}: {
  records: SharedRecord[];
  phone: boolean;
  /** el disco en el que se quedó */
  start: number;
  onAt: (i: number) => void;
  /** abrir la ficha en una hoja */
  onShow: (r: SharedRecord) => void;
  onUnavailable: () => void;
}) {
  const vinilos = useMemo(() => records.map(asVinyl), [records]);
  const shelf = useRef<VinylShelfHandle | null>(null);
  const [active, setActive] = useState(start);
  /** el que está de cara, y lo que tarda en llegar */
  const [open, setOpen] = useState<{ at: number; travel: number } | null>(null);
  const [ready, setReady] = useState(false);
  const [half, setHalf] = useState<number | null>(null);
  const front = records[active];
  const alone = records.length === 1 && !phone;

  // la estantería arranca siempre en el primero: se la lleva a donde estaba
  const resume = useRef(start);
  const settle = useCallback(
    (v: Vinyl) => {
      const i = vinilos.indexOf(v);
      if (i < 0) return;
      if (alone) {
        shelf.current?.open(0, true);
        setOpen({ at: 0, travel: 0 });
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
    [vinilos, onAt, alone],
  );

  const pick = useCallback(
    (v: Vinyl) => {
      const i = vinilos.indexOf(v);
      if (i < 0) return;
      if (phone) return onShow(records[i]);
      setOpen({ at: i, travel: shelf.current?.open(i) ?? 0 });
      setActive(i);
    },
    [vinilos, records, phone, onShow],
  );

  const isOpen = open !== null;
  const travel = open?.travel ?? 0;
  useEffect(() => {
    if (!isOpen) return setReady(false);
    const t = setTimeout(() => setReady(true), OPEN_MS + travel);
    return () => clearTimeout(t);
  }, [isOpen, travel]);

  /** abierto con el teclado: el foco va a los botones y, al cerrar, vuelve al título */
  const byKey = useRef(false);
  const [wasOpen, setWasOpen] = useState(false);
  const close = useCallback(() => {
    if (alone) return;
    setWasOpen(true);
    shelf.current?.close();
    setOpen(null);
  }, [alone]);
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (document.body.dataset.sheetOpen) return;
      if (e.key === "Escape") close();
      // con uno de cara, las flechas pasan al de al lado sin cerrarlo
      else if (e.key === "ArrowRight") shelf.current?.next();
      else if (e.key === "ArrowLeft") shelf.current?.prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, close]);

  const facts = factsOf(front);
  const left = facts.filter((f) => f.label !== "País");
  const right = facts.filter((f) => f.label === "País");
  const name = `${front.title}, de ${artistText(front.artist)}`;

  return (
    <div className="absolute inset-0" style={half === null ? undefined : ({ "--cover-half": `${half}px` } as CSSProperties)}>
      <VinylShelf3D
        handleRef={shelf}
        vertical={phone}
        vinilos={vinilos}
        onOpen={pick}
        onActiveChange={settle}
        onCoverHalfWidth={setHalf}
        onUnavailable={onUnavailable}
        fallback={<ShelfWait />}
      />
      <p className="sr-only" aria-live="polite">
        {`${active + 1} de ${records.length}: ${name}`}
      </p>

      {phone ? (
        <>
          <div aria-hidden className="scrim-top pointer-events-none absolute inset-x-0 top-0 h-[36dvh]" />
          {/* con el dedo se toca la funda; esto es para quien va con teclado o lector */}
          <button
            onClick={() => onShow(front)}
            className="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:bottom-28 focus-visible:left-1/2 focus-visible:z-20 focus-visible:-translate-x-1/2 focus-visible:rounded-full focus-visible:bg-paper focus-visible:px-4 focus-visible:py-2 focus-visible:text-sub focus-visible:text-ink"
          >
            Ver {name}
          </button>
        </>
      ) : (
        <AnimatePresence>
          {open ? (
            <motion.div
              key="open"
              role="group"
              aria-label={name}
              initial={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.18 } }}
              className="absolute inset-0 z-10"
            >
              {/* cualquier sitio de fuera cierra, como en la app */}
              <div aria-hidden className="absolute inset-0" onClick={close} />
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: { duration: 0.4, delay: 0.95 + travel / 1000 } }}
                className="pointer-events-none absolute inset-0"
              >
                <div
                  className="absolute left-1/2 w-[60vw] -translate-x-1/2 -translate-y-full text-center"
                  style={{ top: "calc(50% - var(--cover-half, 21vw) - 16px)" }}
                >
                  <h2 className="truncate text-2xl font-medium leading-tight md:text-3xl md:leading-tight">{front.title}</h2>
                  <p className="mt-1 truncate text-sub text-content-secondary">{artistText(front.artist)}</p>
                </div>
                <Facts facts={left} className="left-6 text-right" style={{ right: "calc(50% + var(--cover-half, 21vw) + 32px)" }} />
                <Facts facts={right} className="right-6" style={{ left: "calc(50% + var(--cover-half, 21vw) + 32px)" }} />
              </motion.div>
              {ready && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.4 }}
                  className="absolute left-1/2 flex -translate-x-1/2 items-center gap-2"
                  style={{ top: "calc(50% + var(--cover-half, 21vw) + 16px)" }}
                >
                  <CopyName key={active} record={front} />
                  {!alone && (
                    <Button
                      ref={(el) => {
                        if (byKey.current) el?.focus({ preventScroll: true });
                      }}
                      variant="ghost"
                      size="sm"
                      onClick={close}
                    >
                      Cerrar
                    </Button>
                  )}
                </motion.div>
              )}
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
                ref={(el) => {
                  if (!el || !byKey.current) return;
                  byKey.current = false;
                  el.focus({ preventScroll: true });
                }}
                onClick={(e) => {
                  // sin ratón de por medio, el clic no lleva cuenta
                  byKey.current = e.detail === 0;
                  pick(vinilos[active]);
                }}
                aria-label={`Ver ${name}`}
                className="pointer-events-auto max-w-full text-center"
              >
                {front.year && <span className="label block text-paper/50">{front.year}</span>}
                <span className="mt-2 block text-4xl font-medium leading-none md:text-5xl md:leading-none [text-wrap:balance]">
                  {front.title}
                </span>
                <span className="mt-2 block text-sub text-content-secondary">{artistText(front.artist)}</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      )}

      {/* las fundas se pierden en lo oscuro, y encima se lee la invitación */}
      <div
        inert={isOpen && !alone}
        className={`pointer-events-none absolute inset-x-0 bottom-0 z-[5] bg-gradient-to-t from-ink from-45% to-transparent pt-8 transition-opacity duration-300 [&_a]:pointer-events-auto ${isOpen && !alone ? "opacity-0" : ""} ${alone ? "[@media(max-height:760px)]:hidden" : ""}`}
      >
        <MakeYours />
      </div>
    </div>
  );
}

function Facts({
  facts,
  className,
  style,
}: {
  facts: ReturnType<typeof factsOf>;
  className: string;
  style: CSSProperties;
}) {
  return (
    <dl className={`absolute top-[42%] -translate-y-1/2 space-y-3.5 ${className}`} style={style}>
      {facts.map((f) => (
        <div key={f.label}>
          <dt className="label text-paper/50">{f.label}</dt>
          <dd className="mt-0.5 text-sub text-content-secondary [overflow-wrap:anywhere]">{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}
