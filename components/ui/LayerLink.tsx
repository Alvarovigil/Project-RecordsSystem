"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { useRef, type ComponentProps, type MouseEvent } from "react";
import { hint, type Known } from "@/lib/data/known";
import { go } from "@/lib/go";

/**
 * Lo pulsado, mientras se espera: se apaga en el mismo toque y, solo si la
 * espera se alarga, late despacio.
 */
export const GOING =
  "data-[going]:!opacity-60 data-[going]:animate-[pulse_1.4s_ease-in-out_0.4s_infinite] data-[going]:motion-reduce:animate-none";

/**
 * Pantallas que hace el servidor en cada visita: merece la pena adelantarlas.
 * La de un artista no: puede costar una pregunta al catálogo, que son contadas.
 */
const MADE_TO_ORDER = /^\/(u|disco)\//;
const asked = new Map<string, number>();
/** lo mismo que tarda el router en dar por vieja una página adelantada */
const FRESH = 4 * 60_000;
/** pasar por encima de camino a otra cosa no es querer pulsarlo */
const DWELL = 80;

/**
 * Un enlace a otra pantalla de la aplicación, esté donde esté dibujado.
 *
 * Responde en el mismo toque y deja puesto lo que haya abierto encima hasta
 * que la pantalla nueva está pintada (lib/go). `onNavigate` es lo que lo
 * cierra, y se llama entonces.
 *
 * La página se pide entera con la primera señal de que se va a pulsar —el
 * ratón encima, el foco, el dedo apoyado—, no por estar a la vista. `known` es
 * lo que la tarjeta ya sabe de adónde lleva, para pintarlo al llegar.
 *
 * Con una tecla (otra pestaña, otra ventana) manda el navegador.
 */
export default function LayerLink({
  href,
  onNavigate,
  onClick,
  onPointerEnter,
  onPointerLeave,
  onPointerDown,
  onFocus,
  onBlur,
  known,
  className = "",
  ...rest
}: ComponentProps<typeof Link> & { href: string; onNavigate?: () => void; known?: Known }) {
  const router = useRouter();
  const dwell = useRef<ReturnType<typeof setTimeout>>(undefined);
  const intend = () => {
    if (!MADE_TO_ORDER.test(href) || rest.prefetch === false) return;
    const now = Date.now();
    if (now - (asked.get(href) ?? -Infinity) < FRESH) return;
    asked.set(href, now);
    router.prefetch(href, { kind: "full" as PrefetchKind });
  };
  return (
    <Link
      href={href}
      {...rest}
      className={`${className} ${GOING}`}
      onPointerEnter={(e) => {
        onPointerEnter?.(e);
        if (e.pointerType === "mouse") dwell.current = setTimeout(intend, DWELL);
      }}
      onPointerLeave={(e) => {
        onPointerLeave?.(e);
        clearTimeout(dwell.current);
      }}
      onPointerDown={(e) => {
        onPointerDown?.(e);
        intend();
      }}
      onFocus={(e) => {
        onFocus?.(e);
        dwell.current = setTimeout(intend, DWELL);
      }}
      onBlur={(e) => {
        onBlur?.(e);
        clearTimeout(dwell.current);
      }}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
        if (e.defaultPrevented || rest.target) return;
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        if (known) hint(href, known);
        go(href, { from: e.currentTarget, done: onNavigate }, (to, how) => router[how](to));
      }}
    />
  );
}
