"use client";

import { useReducedMotion } from "framer-motion";
import { useLayoutEffect, useRef } from "react";
import { ACQUIRE, acquireFrames } from "@/lib/acquire-motion";

const once = (ms: number, delay = 0): KeyframeAnimationOptions => ({ duration: ms, delay, fill: "both" });

/** Mueve el elemento como un deseo conseguido mientras `on`; al soltarlo vuelve. */
export function useAcquireMotion<T extends HTMLElement>(on: boolean) {
  const ref = useRef<T>(null);
  const still = useReducedMotion() === true;
  useLayoutEffect(() => {
    if (!on) return;
    const move = ref.current?.animate(acquireFrames(still), once(ACQUIRE.ms));
    return () => move?.cancel();
  }, [on, still]);
  return ref;
}

/**
 * Lo que se pone encima de una portada cuando «ya lo tengo»: un brillo que la
 * cruza y un check. Los tiempos, en lib/acquire-motion.
 *
 * `moves`: se va también él, para cuando la portada de debajo se mueve por su
 * cuenta (la estantería en 3D).
 */
export default function Acquired({ moves = false }: { moves?: boolean }) {
  const box = useAcquireMotion<HTMLSpanElement>(moves);
  const shine = useRef<HTMLSpanElement>(null);
  const badge = useRef<HTMLSpanElement>(null);
  const tick = useRef<SVGPathElement>(null);
  const still = useReducedMotion() === true;

  useLayoutEffect(() => {
    const { check } = ACQUIRE;
    const all = [
      badge.current?.animate(
        still
          ? [{ opacity: 0 }, { opacity: 1 }]
          : [
              { opacity: 0, transform: "scale(0.86)" },
              { opacity: 1, transform: "scale(1)" },
            ],
        { ...once(check.ms, check.at), easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      ),
      still
        ? null
        : tick.current?.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
            ...once(check.ms, check.at + 60),
            easing: "ease-out",
          }),
      still
        ? null
        : shine.current?.animate([{ transform: "translateX(-100%)" }, { transform: "translateX(100%)" }], {
            ...once(ACQUIRE.shine.ms, ACQUIRE.shine.at),
            easing: "cubic-bezier(0.45, 0, 0.35, 1)",
          }),
    ];
    return () => all.forEach((a) => a?.cancel());
  }, [still]);

  return (
    <span ref={box} aria-hidden className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
      <span className="absolute inset-0 overflow-hidden">
        {!still && (
          <span
            ref={shine}
            className="absolute inset-0 bg-[linear-gradient(105deg,transparent_34%,rgb(255_255_255/0.34)_50%,transparent_66%)]"
          />
        )}
      </span>
      <span ref={badge} className="flex h-11 w-11 items-center justify-center rounded-full bg-paper text-ink">
        <svg width="17" height="17" viewBox="0 0 14 14" fill="none">
          <path
            ref={tick}
            d="M2.5 7.4 L5.6 10.5 L11.5 3.8"
            pathLength={1}
            strokeDasharray="1"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </span>
  );
}
