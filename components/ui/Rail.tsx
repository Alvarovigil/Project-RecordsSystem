"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Un carril de portadas que también se puede mover con un ratón.
 *
 * Con el dedo un carril se arrastra; con un ratón no hay gesto, y la rueda
 * vertical no lo mueve. En escritorio los carriles de Explorar, del perfil y
 * del artista enseñaban la pieza cortada por la derecha —«hay más»— y luego no
 * daban manera de llegar a ella salvo con un trackpad o mayúsculas + rueda,
 * que no sabe casi nadie. Las flechas salen solo donde hay puntero fino y
 * hover (en un móvil no existen), solo al pasar por encima, y solo hacia el
 * lado en el que queda algo.
 *
 * Es el mismo `<ul class="rail rail-page">` de siempre: el margen, el imantado
 * y la sangría siguen saliendo del CSS (globals.css, «rail»).
 */
export default function Rail({
  children,
  className = "",
  label,
  arrowTop = "40%",
}: {
  children: React.ReactNode;
  /** las utilidades del `<ul>`: hueco entre piezas, márgenes, padding */
  className?: string;
  /** lo que es el carril, para las flechas («Racks», «Discos»…) */
  label?: string;
  /**
   * A qué altura van las flechas. Por defecto, algo por encima del centro:
   * debajo de cada pieza hay dos líneas de texto, y centradas en el conjunto
   * caían encima del título.
   */
  arrowTop?: string;
}) {
  const ref = useRef<HTMLUListElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 4);
    // lo que queda es lo que asoma de la última pieza, no el respiro que lleva
    // detrás: contándolo, la flecha seguía ahí con todo ya a la vista
    const last = el.lastElementChild?.getBoundingClientRect();
    setCanNext(Boolean(last && last.right > el.getBoundingClientRect().right + 4));
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", measure);
      ro.disconnect();
    };
  }, [measure]);

  // las piezas llegan después (portadas que cargan, listas que se piden)
  useEffect(measure);

  const go = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // un poco menos de una pantalla: la última pieza que se veía sigue a la
    // vista y sirve de referencia de dónde estabas
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <div className="rail-frame group/rail relative">
      <ul ref={ref} className={`rail rail-page ${className}`}>
        {children}
      </ul>
      <RailArrow dir={-1} show={canPrev} top={arrowTop} label={label} onClick={() => go(-1)} />
      <RailArrow dir={1} show={canNext} top={arrowTop} label={label} onClick={() => go(1)} />
    </div>
  );
}

function RailArrow({
  dir,
  show,
  top,
  label,
  onClick,
}: {
  dir: 1 | -1;
  show: boolean;
  top: string;
  label?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      tabIndex={show ? 0 : -1}
      aria-hidden={!show}
      aria-label={`${dir === 1 ? "Siguientes" : "Anteriores"}${label ? ` · ${label}` : ""}`}
      data-dir={dir === 1 ? "next" : "prev"}
      data-show={show ? "1" : undefined}
      className="rail-arrow pressable z-10 h-10 w-10 items-center justify-center rounded-full bg-surface-overlay/90 text-paper shadow-popover backdrop-blur-md transition-[opacity,background-color] duration-fast hover:bg-surface-pill"
      style={{ top }}
    >
      <svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden>
        <path
          d={dir === 1 ? "M6.5 3.5 L12.5 9 L6.5 14.5" : "M11.5 3.5 L5.5 9 L11.5 14.5"}
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
