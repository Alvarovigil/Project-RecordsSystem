"use client";

import { useState, useRef, useEffect } from "react";
import RecordChoices from "@/components/record/RecordChoices";
import RackChoice from "@/components/community/RackChoice";
import { NewRackRow } from "@/components/community/RackRow";
import Button from "@/components/ui/Button";
import Dots from "@/components/ui/Dots";
import PanelHead from "@/components/ui/PanelHead";
import Popover from "@/components/ui/Popover";
import { SheetRow } from "@/components/ui/Sheet";
import { analyseCover, type Tone } from "@/lib/palette";
import { coverFor } from "@/lib/cover";
import { alsoGoneFor } from "@/lib/shared-collection";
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
  /** desde dónde se ha abierto el menú; null, cerrado */
  menuAt: MenuAt | null;
  onMenu: (at: MenuAt | null) => void;
  /** los tres puntos de la barra de abajo: abren este mismo menú */
  barButton: React.RefObject<HTMLButtonElement | null>;
};

export type MenuAt = "cover" | "bar";

const MENU_W = 272;

/**
 * Los tres puntos sobre la portada del disco abierto, y su menú: uno solo, que
 * también se abre desde la barra de debajo.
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
  menuAt,
  onMenu,
  barButton,
}: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const [spot, setSpot] = useState<React.CSSProperties>();
  const anchor = menuAt === "bar" ? barButton : button;

  // sale de su botón: hacia abajo desde la portada, hacia arriba desde la
  // barra. La lista se mueve por dentro si no cabe entera
  useEffect(() => {
    if (!menuAt) return;
    const place = () => {
      const at = anchor.current?.getBoundingClientRect();
      if (!at) return;
      if (menuAt === "bar") {
        const left = Math.max(16, Math.min(at.left + at.width / 2 - MENU_W / 2, window.innerWidth - MENU_W - 16));
        return setSpot({
          left,
          bottom: window.innerHeight - at.top + 8,
          maxHeight: Math.min(at.top - 24, 520),
          transformOrigin: `${at.left + at.width / 2 - left}px 100%`,
        });
      }
      const top = at.bottom + 8;
      setSpot({
        top,
        right: window.innerWidth - at.right,
        maxHeight: Math.min(window.innerHeight - top - 16, 520),
        transformOrigin: "100% 0",
      });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [menuAt, anchor]);

  /**
   * What the sleeve looks like under each control.
   *
   * White glass over a white cover is nothing at all — and half the sleeves
   * ever printed are mostly paper. A control that floats over artwork cannot
   * pick a colour once and hope; it has to answer to what is behind it, in
   * the corner it actually sits in rather than in the sleeve's average.
   */
  const [look, setLook] = useState<{ corner: Tone; centre: Tone }>({
    corner: "dark",
    centre: "dark",
  });
  useEffect(() => {
    let alive = true;
    void analyseCover(coverFor(vinyl)).then((l) => {
      if (alive) setLook({ corner: l.corner, centre: l.centre });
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
            look.centre === "light"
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

      <div className="pointer-events-auto absolute right-3 top-3">
        <button
          type="button"
          ref={button}
          onClick={() => onMenu(menuAt === "cover" ? null : "cover")}
          /* Glass, like every control that floats over artwork in this app —
             but glass of whichever polarity the sleeve leaves room for. An
             opaque black puck on a sleeve is a hole punched in it; white
             glass on a white sleeve is nothing at all. */
          className={`pressable hit flex h-9 w-9 items-center justify-center rounded-full backdrop-blur-xl transition ${
            look.corner === "light"
              ? "bg-ink/25 text-paper hover:bg-ink/45"
              : "bg-paper/[0.14] text-paper/80 hover:bg-paper/25 hover:text-paper"
          } ${menuAt === "cover" ? "opacity-100" : "reveal-on-hover"}`}
          aria-label={`Opciones de ${vinyl.title}`}
          aria-haspopup
          aria-expanded={menuAt === "cover"}
        >
          <Dots />
        </button>

        <Popover
          open={Boolean(menuAt && spot)}
          onClose={() => onMenu(null)}
          anchor={anchor}
          label={`Opciones de ${vinyl.title}`}
          className="flex w-[17rem] flex-col overflow-hidden"
          style={spot}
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
            onDone={() => onMenu(null)}
          />
        </Popover>
      </div>
    </div>
  );
}

/**
 * Dónde está este disco, y sacarlo de ahí.
 *
 * Todos tus racks en una sola lista, cada uno con su estado: se marca y se
 * desmarca sin que el menú se cierre. El orden es el de cuando se abrió, los
 * que lo tienen primero; si se reordenara al pulsar, la fila se iría de debajo
 * del ratón. Lo que afecta al disco entero va abajo, aparte.
 */
function RecordMenu({
  vinyl,
  collections,
  activeCollectionId,
  coverOf,
  onAddTo,
  onRemoveFrom,
  onCreateList,
  onDelete,
  onCover,
  onEdition,
  onDone,
}: Omit<Props, "isInWishlist" | "onMoveToCollection" | "menuAt" | "onMenu" | "barButton"> & { onDone: () => void }) {
  const [asking, setAsking] = useState<"delete" | "wish" | null>(null);
  const has = (c: Collection) => c.vinylIds.includes(vinyl.id);
  const wishlist = collections.find((c) => c.kind === "wishlist");
  const owned = collections.some((c) => c.kind === "collection" && has(c));
  const wished = Boolean(wishlist && has(wishlist));

  const racks = collections.filter((c) => c.kind !== "wishlist");
  const [order] = useState(() => [...racks.filter(has), ...racks.filter((c) => !has(c))].map((c) => c.id));
  const place = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
  const shown = [...racks].sort((a, b) => place(a.id) - place(b.id));
  const mine = racks.filter((c) => c.kind !== "collection" && !c.sharedBy && has(c)).length;
  const alsoRacks = mine ? ` y de ${mine} ${mine === 1 ? "rack" : "racks"}` : "";
  const holding = racks.filter(has).length;

  if (asking)
    return (
      <div className="p-4">
        <p className="text-sub text-paper">
          {asking === "delete" ? "¿Eliminar este disco?" : "¿Pasarlo a tus deseos?"}
        </p>
        <p className="mt-1 text-caption text-content-muted">
          {vinyl.title} saldrá de tu colección{alsoRacks}.
          {alsoGoneFor(collections.find((c) => c.kind === "collection")?.sharedWith)}
        </p>
        <div className="mt-4 flex gap-2">
          <Button autoFocus size="sm" variant="ghost" block onClick={() => setAsking(null)}>
            Cancelar
          </Button>
          <Button
            size="sm"
            variant={asking === "delete" ? "danger" : "primary"}
            block
            onClick={() => {
              onDone();
              if (asking === "delete") onDelete();
              else if (wishlist) onAddTo(wishlist.id);
            }}
          >
            {asking === "delete" ? "Eliminar" : "Pasar a deseos"}
          </Button>
        </div>
      </div>
    );

  const leaveFor = (go: () => void) => () => {
    onDone();
    go();
  };

  return (
    <>
      {(owned || wished || holding > 0) && (
        <div className="shrink-0 border-b border-line py-1.5">
          <RecordChoices vinyl={vinyl} onCover={leaveFor(onCover)} onEdition={onEdition && leaveFor(onEdition)} />
        </div>
      )}
      <PanelHead title="Tus racks" className="shrink-0 px-3.5 pt-1">
        <span className="text-caption text-content-muted" aria-live="polite">
          {wished ? "En tus deseos" : holding ? `Está en ${holding}` : "En ninguno"}
        </span>
      </PanelHead>
      <ul className="fade-end min-h-0 flex-1 overflow-y-auto overscroll-contain nest-p-1.5 pt-0">
        {shown.map((c) => (
          <li key={c.id}>
            <RackChoice
              rack={c}
              held={has(c)}
              viewing={c.id === activeCollectionId}
              coverOf={coverOf}
              onAdd={() => onAddTo(c.id)}
              onRemove={() => onRemoveFrom(c.id)}
            />
          </li>
        ))}
        {onCreateList && (
          <li>
            <NewRackRow
              onCreate={async (name) => {
                const id = await onCreateList(name);
                if (id) onAddTo(id);
              }}
            />
          </li>
        )}
      </ul>
      {(owned || wished) && (
        <div className="shrink-0 border-t border-line py-1.5">
          {owned && wishlist && <SheetRow label="Pasar a deseos" onClick={() => setAsking("wish")} />}
          {owned && <SheetRow label="Eliminar de mi colección" danger onClick={() => setAsking("delete")} />}
          {!owned && wished && wishlist && (
            <SheetRow
              label="Quitar de deseos"
              danger
              onClick={() => {
                onDone();
                onRemoveFrom(wishlist.id);
              }}
            />
          )}
        </div>
      )}
    </>
  );
}
