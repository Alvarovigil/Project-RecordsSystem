"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Vinyl } from "@/lib/types";
import { coverFor, paletteCoverDataUri } from "@/lib/cover";
import RetryImg from "@/components/ui/RetryImg";
import { SkeletonRecordGrid } from "@/components/ui/Skeleton";
import { CLOSE_GAP } from "@/lib/acquire-motion";
import Acquired, { useAcquireMotion } from "./Acquired";
import { recordCols, type GridWidth } from "./grid-cols";
import Tooltip from "@/components/ui/Tooltip";

/**
 * La cuadrícula de discos. La única.
 *
 * Había cinco: la de tu colección, la de un rack, la de un perfil, la de un
 * artista y la del buscador, cada una con su tamaño de funda, su letra y sus
 * botones. Un disco es el mismo objeto esté donde esté, así que se ve igual,
 * se escucha igual y se guarda desde el mismo sitio. Lo que cambie aquí cambia
 * en todas partes; una pantalla nueva con discos en cuadrícula usa esto.
 *
 * Lo que se pasa de lado (los carriles de Explorar) es otra pieza: `Rail`.
 */
export default function RecordGrid({
  width = "full",
  className = "",
  order,
  children,
}: {
  width?: GridWidth;
  className?: string;
  /** los discos que hay, en orden: cuando uno se va, los demás se deslizan a
   *  cerrar el hueco en vez de saltar */
  order?: string;
  children: ReactNode;
}) {
  const list = useCloseGap(order);
  return (
    <ul ref={list} className={`${recordCols(width)} ${className}`}>
      {children}
    </ul>
  );
}

/** Dónde estaba cada uno antes de que se fuera otro, y de ahí a su sitio nuevo. */
function useCloseGap(order: string | undefined) {
  const list = useRef<HTMLUListElement>(null);
  const was = useRef<{ order?: string; width: number; at: Map<Element, [number, number]> }>({ width: 0, at: new Map() });
  useLayoutEffect(() => {
    const ul = list.current;
    if (!ul || order === undefined) return;
    const before = was.current;
    const at = new Map<Element, [number, number]>();
    for (const li of ul.children as HTMLCollectionOf<HTMLElement>) at.set(li, [li.offsetLeft, li.offsetTop]);
    was.current = { order, width: ul.offsetWidth, at };
    // con otro ancho o añadiendo discos no hay hueco que cerrar
    if (before.order === undefined || before.order === order || before.width !== ul.offsetWidth) return;
    if (at.size >= before.at.size || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const [li, [x, y]] of at) {
      const from = before.at.get(li);
      if (!from || (from[0] === x && from[1] === y)) continue;
      li.animate([{ transform: `translate(${from[0] - x}px, ${from[1] - y}px)` }, { transform: "none" }], {
        duration: CLOSE_GAP.ms,
        easing: CLOSE_GAP.curve,
      });
    }
  });
  return list;
}

export { SkeletonRecordGrid };

/** lo que ofrece la esquina de abajo: guardarlo, o decir que ya es tuyo */
export type TileCorner =
  | { kind: "save"; label: string; onClick: () => void; busy?: boolean; /** sin cuenta: se ve, no se pulsa */ off?: boolean }
  /** un sí que se pulsa: «ya lo tengo», desde los deseos */
  | { kind: "confirm"; label: string; onClick: () => void }
  | { kind: "owned" };

export function RecordTile({
  id,
  vinyl,
  src,
  title,
  subtitle,
  note,
  label,
  onOpen,
  onPlay,
  sounding = false,
  playing = false,
  loading = false,
  dim = false,
  active = false,
  corner,
  acquired = false,
  eager = false,
}: {
  /** para poder traerlo a la vista */
  id?: string;
  /** el disco, si lo hay: su funda dibujada es la red si la portada no llega */
  vinyl?: Vinyl;
  src?: string | null;
  title: string;
  subtitle?: string | null;
  /** una tercera línea, solo donde dice algo («lo puso Ana») */
  note?: string | null;
  /** cómo se lee la portada en voz alta */
  label?: string;
  onOpen: () => void;
  /** sin esto no hay nada que escuchar y no sale el botón */
  onPlay?: () => void;
  /** es el que está puesto, suene o esté en pausa */
  sounding?: boolean;
  playing?: boolean;
  loading?: boolean;
  /** suena otro: este se aparta */
  dim?: boolean;
  /** el que estaba en el centro de la estantería */
  active?: boolean;
  corner?: TileCorner | null;
  /** «ya lo tengo»: se celebra y se va hacia arriba (hooks/useAcquiring) */
  acquired?: boolean;
  eager?: boolean;
}) {
  const [shown, setShown] = useState(false);
  const sleeve = useAcquireMotion<HTMLDivElement>(acquired);
  const cover = src ?? (vinyl ? coverFor(vinyl) : null) ?? "/sleeve-vacio.jpg";
  const round =
    "pressable hit absolute flex h-8 w-8 items-center justify-center rounded-full border border-paper/25 bg-ink/70 text-paper backdrop-blur-sm transition focus-visible:opacity-100";

  return (
    <li id={id} inert={acquired} className={`group relative min-w-0 ${acquired ? "z-10" : ""}`}>
      <div ref={sleeve} className="relative">
        {acquired && <Acquired />}
        <button
          onClick={onOpen}
          className="block w-full text-left"
          aria-label={label ?? (subtitle ? `${subtitle} — ${title}` : title)}
        >
          <span
            className={`relative block aspect-square w-full overflow-hidden bg-paper/[0.03] outline-offset-2 transition ${
              sounding
                ? "outline outline-1 outline-paper/70"
                : active
                  ? "outline outline-1 outline-paper/25"
                  : ""
            }`}
          >
            <RetryImg
              src={cover}
              alt=""
              fallback={vinyl ? paletteCoverDataUri(vinyl) : <PlainSleeve title={title} artist={subtitle} />}
              loading={eager ? "eager" : "lazy"}
              decoding="async"
              onLoad={() => setShown(true)}
              onError={() => setShown(true)}
              // una portada en caché puede estar lista antes de que React escuche
              ref={(el) => {
                if (el?.complete && el.naturalWidth > 0) setShown(true);
              }}
              className={`h-full w-full object-cover transition-[opacity,transform] duration-500 ease-out ${
                shown
                  ? `${dim ? "opacity-45" : "opacity-90"} scale-100 group-hover:opacity-100`
                  : "scale-[1.02] opacity-0"
              }`}
            />
            {sounding && (
              <span className="absolute bottom-2 left-2 flex items-center gap-1.5 bg-ink/70 px-2 py-1 text-paper backdrop-blur-sm">
                <SoundBars animated={playing} />
              </span>
            )}
          </span>
        </button>

        {/* al lado del botón de la portada y no dentro: un botón dentro de otro
            no se alcanza con el lector de pantalla */}
        {onPlay && (
          <button
            onClick={onPlay}
            aria-label={sounding && playing ? `Pausar ${title}` : `Escuchar ${title}`}
            className={`${round} right-2 top-2 ${sounding ? "opacity-100" : "reveal-on-hover"}`}
          >
            {sounding && loading ? (
              <Spinner />
            ) : sounding && playing ? (
              <svg width="10" height="10" viewBox="0 0 14 14" fill="none" aria-hidden>
                <rect x="3" y="2" width="3" height="10" fill="currentColor" />
                <rect x="8" y="2" width="3" height="10" fill="currentColor" />
              </svg>
            ) : (
              <svg width="10" height="10" viewBox="0 0 14 14" fill="none" aria-hidden>
                <path d="M3 2 L12 7 L3 12 Z" fill="currentColor" />
              </svg>
            )}
          </button>
        )}

        {acquired ? null : corner?.kind === "owned" ? (
          <span
            role="img"
            aria-label="En tu colección"
            className="pointer-events-none absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-ink/70 text-paper backdrop-blur-sm"
          >
            <Tick />
          </span>
        ) : corner ? (
          <Tooltip label={corner.label} side="top">
            <button
              onClick={corner.onClick}
              disabled={corner.kind === "save" && (corner.busy || corner.off)}
              aria-label={corner.label}
              className={`${round} bottom-2 right-2 ${corner.kind === "save" && corner.off ? "cursor-not-allowed [&>svg]:opacity-35" : ""} ${
                corner.kind === "confirm" || corner.busy ? "opacity-100" : "reveal-on-hover"
              }`}
            >
              {corner.kind === "confirm" ? (
                <Tick />
              ) : corner.busy ? (
                <Spinner />
              ) : (
                <svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden>
                  <path d="M7 2 V12 M2 7 H12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
              )}
            </button>
          </Tooltip>
        ) : null}
      </div>

      <button
        onClick={onOpen}
        className={`block w-full text-left transition-opacity duration-300 ${acquired ? "opacity-0" : ""}`}
        tabIndex={-1}
        aria-hidden
      >
        <span
          className={`mt-3 block truncate text-sub leading-tight transition ${
            sounding ? "text-paper" : "text-paper/90"
          }`}
        >
          {title}
        </span>
        <span className="mt-1 block truncate label uppercase text-paper/50">
          {subtitle || "\u00a0"}
        </span>
      </button>
      {note && <p className="mt-1 truncate text-caption text-content-faint">{note}</p>}
    </li>
  );
}

/**
 * La portada existe pero no ha llegado, y del disco solo se sabe el nombre: una
 * funda lisa que lo dice. La roja de la casa parecería la portada.
 */
function PlainSleeve({ title, artist }: { title: string; artist?: string | null }) {
  return (
    <span aria-hidden className="absolute inset-0 flex flex-col justify-end bg-[#1c1c1c] p-3">
      <span className="line-clamp-3 text-sub leading-tight text-paper/80 [overflow-wrap:anywhere]">{title}</span>
      {artist && <span className="mt-1 truncate text-caption text-paper/50">{artist}</span>}
    </span>
  );
}

function Tick() {
  return (
    <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden>
      <path d="M2.5 7.4 L5.6 10.5 L11.5 3.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Spinner() {
  return (
    <span aria-hidden className="h-3 w-3 animate-spin rounded-full border-[1.5px] border-current border-t-transparent" />
  );
}

/** Three bars that only move while audio is actually running. */
function SoundBars({ animated }: { animated: boolean }) {
  return (
    <span className="flex h-3 items-end gap-[2px]" aria-hidden>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={`w-[2px] bg-current ${animated ? "sound-bar" : ""}`}
          style={{ height: animated ? undefined : "40%", animationDelay: `${i * 0.16}s` }}
        />
      ))}
    </span>
  );
}
