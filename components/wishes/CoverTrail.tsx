"use client";

import { useEffect, useRef } from "react";
import RetryImg from "@/components/ui/RetryImg";

/** cada cuánto camino sale una, en partes de su ancho */
const EVERY = 0.62;
/** lo que se tarda en alcanzar al cursor (por segundo), y a lo más que se va (px/s): así salen a un paso parejo */
const CHASE = 9;
const TOP = 1900;
/** desde cuánto más atrás llega cada una (px) */
const BACK = 44;
/** lo que vive cada una */
const LIFE = 1150;
/** piezas de sobra para que ninguna se corte a medias; con una lista corta se repiten */
const PIECES = 22;
/** sin ratón, lo que se espera al dedo antes de volver a moverse sola */
const REST = 1500;

/**
 * Las fundas que van saliendo al paso del cursor.
 *
 * Quieto, no hay nada. Al moverse, algo invisible lo sigue con suavidad y va
 * dejando fundas en su camino, a la misma distancia unas de otras: se van en el
 * orden en que salieron, y al soltar el ratón la cola termina de llegar. Se
 * apagan a oscuras y no transparentes, para que no se vea una a través de otra.
 * En una pantalla táctil no hay cursor: lo hace uno imaginario, despacio, y el
 * dedo se lo quita.
 */
export default function CoverTrail({ covers }: { covers: string[] }) {
  const items = useRef<(HTMLDivElement | null)[]>([]);
  const pieces = covers.length ? Array.from({ length: Math.max(PIECES, covers.length) }, (_, i) => covers[i % covers.length]) : [];

  useEffect(() => {
    const nodes = items.current.filter(Boolean) as HTMLDivElement[];
    if (!nodes.length || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const touch = window.matchMedia("(hover: none)").matches;
    let to: { x: number; y: number } | null = null;
    /** lo que lo sigue, y dónde dejó la última */
    let at = { x: 0, y: 0 };
    let last = { x: 0, y: 0 };
    let moved = -Infinity;
    let then = performance.now();
    let next = 0;
    let frame = 0;

    const aim = (x: number, y: number) => {
      if (!to) at = last = { x, y };
      to = { x, y };
    };
    const onMove = (e: PointerEvent) => {
      moved = performance.now();
      aim(e.clientX, e.clientY);
    };

    /** deja una en `p`, viniendo en la dirección `dir` */
    const show = (p: { x: number; y: number }, dir: { x: number; y: number }) => {
      const node = nodes[next % nodes.length];
      const half = node.offsetWidth / 2;
      const put = (back: number, scale: number) =>
        `translate3d(${(p.x - half - dir.x * back).toFixed(1)}px, ${(p.y - half - dir.y * back).toFixed(1)}px, 0) scale(${scale})`;
      for (const a of node.getAnimations({ subtree: true })) a.cancel();
      node.style.zIndex = String(++next);
      node.animate(
        [
          { opacity: 1, transform: put(BACK, 0.9), easing: "cubic-bezier(0.16, 0.8, 0.3, 1)" },
          { opacity: 1, transform: put(0, 1), offset: 0.55, easing: "ease-in" },
          { opacity: 1, transform: put(-6, 0.97) },
        ],
        { duration: LIFE },
      );
      node.lastElementChild!.animate(
        [{ opacity: 0.85, easing: "ease-out" }, { opacity: 0, offset: 0.16 }, { opacity: 0, offset: 0.36, easing: "ease-in-out" }, { opacity: 1 }],
        { duration: LIFE },
      );
    };

    const step = (now: number) => {
      const dt = Math.min((now - then) / 1000, 0.05);
      then = now;
      if (touch && now - moved > REST) {
        const t = now * 0.0014;
        aim(window.innerWidth * (0.5 + 0.42 * Math.cos(t)), window.innerHeight * (0.5 + 0.32 * Math.sin(t * 1.6)));
      }
      if (to) {
        const far = Math.hypot(to.x - at.x, to.y - at.y);
        const go = Math.min(far * (1 - Math.exp(-CHASE * dt)), TOP * dt);
        if (far > 0.1) at = { x: at.x + ((to.x - at.x) / far) * go, y: at.y + ((to.y - at.y) / far) * go };
        const gone = Math.hypot(at.x - last.x, at.y - last.y);
        if (gone >= nodes[0].offsetWidth * EVERY) {
          show(at, { x: (at.x - last.x) / gone, y: (at.y - last.y) / gone });
          last = at;
        }
      }
      frame = requestAnimationFrame(step);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
    };
  }, [pieces.length]);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      {pieces.map((src, i) => (
        <div
          key={i}
          ref={(el) => {
            items.current[i] = el;
          }}
          className="absolute left-0 top-0 aspect-square w-[30vw] max-w-[176px] opacity-0 will-change-transform"
        >
          <RetryImg src={src} alt="" className="h-full w-full rounded-[3px] object-cover" />
          <div className="absolute -inset-px bg-ink opacity-0" />
        </div>
      ))}
    </div>
  );
}
