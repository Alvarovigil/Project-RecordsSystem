"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import RetryImg from "@/components/ui/RetryImg";
import { haptic } from "@/lib/platform";

export type Pick = { id: string; cover: string | null; title: string; artist: string };

const SEATS = 3;
/** entre portadas; la misma cuenta la hacen el ancho y los pasos */
const GAP = 8;
const SETTLE = 180;

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Los tres sitios de tus favoritos, en fila y en su orden, como en el perfil.
 *
 * Tocar uno lo quita y arrastrarlo lo cambia de sitio; con teclado, las flechas
 * y Suprimir. Con `replacing` se está preguntando cuál sale: tocar uno lo cede.
 *
 * El dedo es de la fila mientras hay algo que ordenar: ni la lista se desplaza
 * ni la hoja se cierra (por eso el gesto se escucha en el propio elemento y no
 * con los manejadores de React, que llegan después que los de la hoja).
 */
export default function PickSlots({
  picks,
  onOrder,
  onTake,
  replacing = false,
  from,
  className = "",
}: {
  picks: Pick[];
  onOrder: (ids: string[]) => void;
  /** se ha pulsado uno: quitarlo, o cederlo si se está cambiando */
  onTake: (id: string) => void;
  replacing?: boolean;
  /** de dónde sale cada portada recién elegida, para que llegue desde allí */
  from?: React.RefObject<Map<string, DOMRect>>;
  className?: string;
}) {
  const row = useRef<HTMLUListElement>(null);
  const ids = picks.map((p) => p.id);
  /** el orden que se ve mientras se mueve; al posarse, pasa a ser el de verdad */
  const [view, setView] = useState<string[] | null>(null);
  const [drag, setDrag] = useState<{ id: string; x: number } | null>(null);
  const dragged = useRef(false);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const focus = useRef<string | null>(null);
  const order = view && view.length === ids.length && view.every((id) => ids.includes(id)) ? view : ids;
  const how = useId();
  const [said, setSaid] = useState("");

  const now = useRef({ ids, order, onOrder });
  useLayoutEffect(() => {
    now.current = { ids, order, onOrder };
  });
  useEffect(() => () => clearTimeout(settle.current), []);

  const land = (next: string[]) => {
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      now.current.onOrder(next);
      setView(null);
    }, SETTLE);
  };
  const move = (id: string, to: number) => {
    const rest = now.current.order.filter((x) => x !== id);
    rest.splice(to, 0, id);
    setView(rest);
    return rest;
  };

  // al cambiar de sitio en la página, el navegador suelta el foco
  const key = ids.join();
  useEffect(() => {
    if (!focus.current) return;
    row.current?.querySelector<HTMLElement>(`[data-pick="${CSS.escape(focus.current)}"] button`)?.focus();
    focus.current = null;
  }, [key]);

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    let hold: { id: string; x: number; at: number; pointer: number; step: number; moving: boolean } | null = null;
    let next: string[] | null = null;
    const down = (e: PointerEvent) => {
      dragged.current = false;
      const li = (e.target as Element).closest<HTMLElement>("[data-pick]");
      const { order } = now.current;
      if (!li || e.button !== 0 || order.length < 2) return;
      e.stopPropagation();
      const id = li.dataset.pick!;
      hold = { id, x: e.clientX, at: order.indexOf(id), pointer: e.pointerId, step: li.offsetWidth + GAP, moving: false };
      next = null;
    };
    const drift = (e: PointerEvent) => {
      if (!hold || e.pointerId !== hold.pointer) return;
      const dx = e.clientX - hold.x;
      if (!hold.moving) {
        if (Math.abs(dx) < 6) return;
        hold.moving = true;
        dragged.current = true;
        el.setPointerCapture(hold.pointer);
      }
      const last = now.current.order.length - 1;
      // no se sale de la fila
      const x = Math.max(-8, Math.min(last * hold.step + 8, hold.at * hold.step + dx));
      setDrag({ id: hold.id, x });
      const to = Math.max(0, Math.min(last, Math.round(x / hold.step)));
      if (now.current.order.indexOf(hold.id) !== to) {
        haptic("tick");
        next = move(hold.id, to);
        now.current.order = next;
      }
    };
    const up = (e: PointerEvent) => {
      if (!hold || e.pointerId !== hold.pointer) return;
      hold = null;
      setDrag(null);
      if (next) land(next);
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", drift);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", drift);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
  }, []);

  return (
    <>
      <ul
        ref={row}
        className={`relative select-none ${className}`}
        style={{ "--w": `calc((100% - ${GAP * (SEATS - 1)}px) / ${SEATS})` } as React.CSSProperties}
      >
        {/* los sitios, siempre debajo: al quitar o mover una, se ve de dónde sale */}
        <li aria-hidden className="grid grid-cols-3" style={{ gap: GAP }}>
          {Array.from({ length: SEATS }, (_, i) => (
            <span
              key={i}
              className="flex aspect-square items-center justify-center rounded-[3px] bg-paper/[0.05] text-caption tabular-nums text-content-faint"
            >
              {i + 1}
            </span>
          ))}
        </li>
        {picks.map((p) => {
          const at = order.indexOf(p.id);
          const held = drag?.id === p.id;
          return (
            <li
              key={p.id}
              data-pick={p.id}
              className={`absolute left-0 top-0 ${held ? "z-10" : "transition-transform duration-[180ms] ease-out motion-reduce:transition-none"} ${
                picks.length > 1 ? "touch-none" : ""
              }`}
              style={{
                width: "var(--w)",
                transform: held ? `translateX(${drag.x}px) scale(1.04)` : `translateX(calc(${at} * (100% + ${GAP}px)))`,
              }}
            >
              <button
                type="button"
                aria-label={
                  replacing ? `Cambiar ${p.title}, puesto ${at + 1}` : `Quitar ${p.title}, puesto ${at + 1} de ${SEATS}`
                }
                aria-describedby={!replacing && picks.length > 1 ? how : undefined}
                onClick={() => {
                  if (dragged.current) return void (dragged.current = false);
                  onTake(p.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Delete" || e.key === "Backspace") {
                    e.preventDefault();
                    return onTake(p.id);
                  }
                  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
                  if (!step || replacing) return;
                  e.preventDefault();
                  const to = at + step;
                  if (to < 0 || to >= order.length) return;
                  focus.current = p.id;
                  const next = move(p.id, to);
                  setSaid(`${p.title}, puesto ${to + 1}`);
                  land(next);
                }}
                className={`group relative block aspect-square w-full rounded-[3px] outline-none focus-visible:ring-2 focus-visible:ring-paper focus-visible:ring-offset-2 focus-visible:ring-offset-ink ${
                  picks.length > 1 && !replacing ? "cursor-grab active:cursor-grabbing" : ""
                }`}
              >
                <Landing id={p.id} from={from}>
                  <RetryImg src={p.cover} alt="" draggable={false} className="h-full w-full rounded-[3px] bg-surface-raised object-cover" />
                </Landing>
                <span
                  aria-hidden
                  className={`absolute flex items-center justify-center rounded-full bg-ink/75 text-paper backdrop-blur-md transition-opacity duration-fast ${
                    replacing
                      ? "inset-0 m-auto h-7 w-7"
                      : "right-1 top-1 h-[18px] w-[18px] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                  } ${held ? "!opacity-0" : ""}`}
                >
                  {replacing ? (
                    <Swap />
                  ) : (
                    <svg width="7" height="7" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                      <path d="M2.5 2.5 L11.5 11.5 M11.5 2.5 L2.5 11.5" />
                    </svg>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <span id={how} hidden>
        Flechas para cambiarlo de sitio.
      </span>
      <span aria-live="polite" className="sr-only">
        {said}
      </span>
    </>
  );
}

export const Swap = () => (
  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3 5.5h9.5M10 3l2.5 2.5L10 8M13 10.5H3.5M6 8l-2.5 2.5L6 13" />
  </svg>
);

/** Si se sabe de dónde viene, la portada viaja desde allí hasta su sitio. */
function Landing({ id, from, children }: { id: string; from?: React.RefObject<Map<string, DOMRect>>; children: React.ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const start = from?.current?.get(id);
    from?.current?.delete(id);
    const el = ref.current;
    if (!start || !el || still()) return;
    const end = el.getBoundingClientRect();
    el.animate(
      [
        {
          transformOrigin: "0 0",
          transform: `translate(${start.x - end.x}px, ${start.y - end.y}px) scale(${start.width / end.width})`,
        },
        { transformOrigin: "0 0", transform: "none" },
      ],
      { duration: 340, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }, [id, from]);
  return (
    <span ref={ref} className="block h-full w-full">
      {children}
    </span>
  );
}
