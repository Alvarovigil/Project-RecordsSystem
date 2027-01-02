"use client";

import { useEffect, useRef, useState } from "react";
import RecordMenu from "@/components/record/RecordMenu";
import Popover from "@/components/ui/Popover";
import { analyseCover, type Tone } from "@/lib/palette";
import { coverFor } from "@/lib/cover";
import { loadEditions } from "@/lib/editions-client";
import type { Vinyl } from "@/lib/types";
import type { Collection } from "@/lib/collections";

type Props = {
  vinyl: Vinyl;
  collections: Collection[];
  activeCollectionId: string;
  isInWishlist?: boolean;
  coverOf?: (vinylId: string) => string | null;
  onAddTo: (collectionId: string) => void;
  onMoveToCollection?: () => void;
  onRemoveFrom: (collectionId: string) => void;
  onCreateList?: (name: string) => Promise<string> | string;
  onDelete: () => void;
  onCover: () => void;
  /** sin esto, el menú no ofrece cambiarla */
  onEdition?: () => void;
  menuOpen: boolean;
  onMenuClose: () => void;
  /** los tres puntos de la barra de debajo, de donde sale el menú */
  barButton: React.RefObject<HTMLButtonElement | null>;
};

const MENU_W = 272;

/**
 * El menú del disco abierto, que sale de los tres puntos de la barra de debajo,
 * y «Ya lo tengo» sobre la portada si está en deseos.
 */
export default function VinylEditOverlay({
  vinyl,
  collections,
  activeCollectionId,
  isInWishlist,
  coverOf,
  onAddTo,
  onMoveToCollection,
  onRemoveFrom,
  onCreateList,
  onDelete,
  onCover,
  onEdition,
  menuOpen,
  onMenuClose,
  barButton,
}: Props) {
  const [spot, setSpot] = useState<React.CSSProperties>();
  const stepBack = useRef<() => boolean>(() => false);

  // cuántas ediciones hay, al acercarse a los tres puntos: así el menú ya nace
  // con sus filas. No antes, que el catálogo tiene las consultas contadas
  const kept = collections.some((c) => c.vinylIds.includes(vinyl.id));
  const edition = onEdition && kept ? vinyl.discogsId : null;
  useEffect(() => {
    const at = barButton.current;
    if (!at || !edition) return;
    const ask = () => void loadEditions(edition);
    at.addEventListener("pointerenter", ask);
    at.addEventListener("focus", ask);
    return () => {
      at.removeEventListener("pointerenter", ask);
      at.removeEventListener("focus", ask);
    };
  }, [barButton, edition]);

  // hacia arriba desde su botón. La lista se mueve por dentro si no cabe entera
  useEffect(() => {
    if (!menuOpen) return;
    const place = () => {
      const at = barButton.current?.getBoundingClientRect();
      if (!at) return;
      const left = Math.max(16, Math.min(at.left + at.width / 2 - MENU_W / 2, window.innerWidth - MENU_W - 16));
      setSpot({
        left,
        bottom: window.innerHeight - at.top + 8,
        maxHeight: Math.min(at.top - 24, 520),
        transformOrigin: `${at.left + at.width / 2 - left}px 100%`,
      });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [menuOpen, barButton]);

  /**
   * What the sleeve looks like under each control.
   *
   * White glass over a white cover is nothing at all — and half the sleeves
   * ever printed are mostly paper. A control that floats over artwork cannot
   * pick a colour once and hope; it has to answer to what is behind it, in
   * the spot it actually sits in rather than in the sleeve's average.
   */
  const [centre, setCentre] = useState<Tone>("dark");
  useEffect(() => {
    let alive = true;
    void analyseCover(coverFor(vinyl)).then((l) => {
      if (alive) setCentre(l.centre);
    });
    return () => {
      alive = false;
    };
  }, [vinyl]);

  return (
    <div
      className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 group"
      /**
       * The sleeve's real rectangle, not a guess at it.
       *
       * This box was `min(36vw, 50vh)` — a pair of numbers that happened to
       * land near the cover on the window it was written on. The shelf
       * publishes `--cover-half` every frame, measured from the actual
       * geometry (field of view, camera distance, window), and everything
       * else on this screen is already positioned off it. A corner control
       * anchored to an approximation is not in the corner: it floats inside
       * the artwork, which is exactly what it was doing.
       */
      style={{
        width: "calc(var(--cover-half, 21vw) * 2)",
        height: "calc(var(--cover-half, 21vw) * 2)",
      }}
    >
      {/* hover sensor — covers the whole cover area */}
      <div className="pointer-events-auto absolute inset-0" />

      {/* big central CTA only visible when this vinyl is in the wishlist */}
      {isInWishlist && onMoveToCollection && (
        <button
          onClick={onMoveToCollection}
          /* Same material as the pencil, same words as the phone. It was a
             black tablet laid on the artwork with a two-line label in tracked
             capitals; over a bright sleeve that is the loudest thing on the
             screen and it is not even the main action. */
          className={`pointer-events-auto reveal-on-hover absolute left-1/2 top-1/2 flex h-11 -translate-x-1/2 -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-full px-5 text-[13px] backdrop-blur-xl transition ${
            centre === "light"
              ? "bg-ink/30 text-paper hover:bg-ink/50"
              : "bg-paper/[0.14] text-paper hover:bg-paper/25"
          }`}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
            <path d="M2.5 7.4 L5.6 10.5 L11.5 3.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Ya lo tengo
        </button>
      )}

      <div className="pointer-events-auto">
        <Popover
          open={Boolean(menuOpen && spot)}
          onClose={onMenuClose}
          anchor={barButton}
          label={`Opciones de ${vinyl.title}`}
          className="flex w-[17rem] flex-col overflow-hidden"
          style={spot}
          onEscape={() => stepBack.current()}
        >
          <RecordMenu
            vinyl={vinyl}
            collections={collections}
            activeCollectionId={activeCollectionId}
            coverOf={coverOf}
            onAddTo={onAddTo}
            onRemoveFrom={onRemoveFrom}
            onCreateList={onCreateList}
            onDelete={onDelete}
            onCover={onCover}
            onEdition={onEdition}
            onOwn={isInWishlist ? onMoveToCollection : undefined}
            onDone={onMenuClose}
            stepBack={stepBack}
          />
        </Popover>
      </div>
    </div>
  );
}
