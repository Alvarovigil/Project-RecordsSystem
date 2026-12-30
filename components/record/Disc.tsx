"use client";

import { usePresence } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { labelOf, paintDisc, tintOf, type Dressing } from "@/lib/vinyl/paint";
import { paperInks } from "@/lib/vinyl/paper";
import type { OneDisc } from "@/lib/vinyl/pressing";
import { useDisc, type DiscOf } from "@/hooks/useDisc";

/**
 * El vinilo, dibujado. Gira él; la luz no.
 *
 * El brillo es de la lámpara de la habitación y va en una capa aparte, quieta:
 * si girase con el disco parecería una pegatina.
 */
export function Disc({ dress, spinning = false, className = "" }: { dress: Dressing; spinning?: boolean; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const px = Math.min(1100, Math.round(el.offsetWidth * Math.min(3, window.devicePixelRatio || 1)));
    if (px > 0) paintDisc(el, px, dress);
  }, [dress]);
  return (
    <span
      aria-hidden
      className={`disc block aspect-square rounded-full ${className}`}
      style={{ "--label": `${labelOf(dress.size) * 100}%` } as React.CSSProperties}
    >
      <canvas ref={canvas} className="disc-body block h-full w-full" data-spinning={spinning || undefined} />
      <span className="disc-light absolute inset-0 rounded-full" />
    </span>
  );
}

/**
 * La funda con su disco asomando por la derecha.
 *
 * Al tocarla, el disco sale y gira despacio; otra vez, y vuelve. Mientras no se
 * sepa de qué es, la funda está sola: el disco sale cuando está listo, y nunca
 * uno inventado. Cuánto asoma y cuánto encoge la pareja al sacarlo lo decide
 * cada pantalla (`.sleeve` en globals.css), que es la que sabe el sitio que hay.
 */
export function SleeveWithDisc({
  children,
  playing,
  ...of
}: DiscOf & {
  children: React.ReactNode;
  /** el disco sale porque suena, y no al tocar la funda: la funda es un enlace */
  playing?: boolean;
}) {
  const discs = useDisc(of);
  const [pulled, setOut] = useState(false);
  const out = playing ?? pulled;
  const which = `${of.discogsId}:${of.title}`;
  useEffect(() => setOut(false), [which]);
  // el botón es la funda; al disco también se le puede dar, y así sabe si lo miras
  const onDisc = playing === undefined ? () => setOut((v) => !v) : undefined;

  return (
    <div className="sleeve" data-disc={discs ? "" : undefined} data-out={(discs && out) || undefined}>
      {discs
        ?.map((d, i) => (
          <span key={`${which}:${i}`} className="sleeve-disc" data-second={i > 0 || undefined} data-touch={onDisc ? "" : undefined} onClick={onDisc}>
            <Disc dress={d} spinning={out && i === 0} />
          </span>
        ))
        .reverse()}
      <div className="relative">{children}</div>
      {discs && playing === undefined && (
        <button
          type="button"
          onClick={() => setOut((v) => !v)}
          aria-label={out ? "Guardar el disco en su funda" : "Sacar el disco de la funda"}
          className="sleeve-touch absolute inset-y-0 left-0 rounded-[3px]"
        />
      )}
    </div>
  );
}

const NO_PRINT = { title: "", artist: "", label: null, catno: null, year: null };
const PAPER: [number, number, number][] = [[214, 205, 186], [40, 38, 36]];

/** La funda y su vinilo en pequeño, para distinguir ediciones en una lista. */
export function SmallSleeve({ discs, children }: { discs: OneDisc[]; children: React.ReactNode }) {
  const dressed = useMemo(
    () => discs.slice(0, 2).map((d, i) => ({ ...d, print: NO_PRINT, inks: paperInks(PAPER, tintOf(d.look)), seed: 5 + i * 11 })),
    [discs],
  );
  return (
    <span className="sleeve sleeve-small block shrink-0" data-disc={dressed.length ? "" : undefined}>
      {dressed
        .map((d, i) => (
          <span key={i} className="sleeve-disc" data-second={i > 0 || undefined}>
            <Disc dress={d} />
          </span>
        ))
        .reverse()}
      <span className="relative block">{children}</span>
    </span>
  );
}

/** Milisegundos desde que se abre la funda hasta que asoma el disco: su canto
 *  derecho ya está en su sitio, y los dos acaban de llegar a la vez. */
export const DISC_AT = 1250;

/**
 * Lo mismo para la estantería de escritorio, donde la funda es 3D: el disco va
 * por encima del lienzo, recortado justo en el canto derecho de la funda para
 * que parezca salir de ella.
 */
export function ShelfDisc({
  shown,
  out,
  onToggle,
  onPeek,
  ...of
}: DiscOf & {
  /** la funda ya está casi de cara: antes, el disco se pinta sin que se vea */
  shown: boolean;
  out: boolean; onToggle: () => void; /** cuánto asoma, en partes de media funda */ onPeek: (share: number) => void }) {
  const discs = useDisc(of);
  const many = shown ? (discs?.length ?? 0) : 0;
  useEffect(() => {
    if (!many) return;
    onPeek(many > 1 ? 0.28 : 0.2);
    return () => onPeek(0);
  }, [many, onPeek]);
  /* al cerrar el disco, el vinilo vuelve a su funda antes de que ella se gire */
  const [present, gone] = usePresence();
  useEffect(() => {
    if (present) return;
    const t = setTimeout(gone, many ? 380 : 0);
    return () => clearTimeout(t);
  }, [present, gone, many]);
  if (!discs) return null;
  return (
    <div className="shelf-disc" data-out={(present && out) || undefined} data-gone={present ? undefined : out ? "out" : ""} data-wait={shown ? undefined : ""} inert={!present || !shown}>
      {discs
        .map((d, i) =>
          i === 0 ? (
            <button
              key={i}
              type="button"
              onClick={onToggle}
              aria-label={out ? "Guardar el disco en su funda" : "Sacar el disco de la funda"}
            >
              <Disc dress={d} spinning={out} />
            </button>
          ) : (
            // al pasar por él, el de delante se aparta (globals.css); el botón es el otro
            <span key={i} data-second="" onClick={onToggle}>
              <Disc dress={d} />
            </span>
          ),
        )
        .reverse()}
    </div>
  );
}
