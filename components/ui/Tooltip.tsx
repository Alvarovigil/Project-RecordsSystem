"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** when the last one closed: the next door neighbour does not make you wait again */
let lastSeen = 0;
const WAIT = 450;
const WARM = 400;
const GAP = 6;
const EDGE = 8;

/**
 * El único aviso del producto, en vez del gris del sistema (un `title` no pasa
 * eslint).
 *
 * - **Solo si añade algo**: un icono que no se explica solo, un nombre que no
 *   cabe (`cut`: sale únicamente si de verdad está cortado). Si hace falta para
 *   usar el mando, va escrito en el mando.
 * - **Espera**, y el de al lado ya no: pasar el ratón no llena la pantalla.
 * - **No estorba**: fuera de lo que señala, dentro de la ventana, y se va al
 *   pulsar, al desplazar o con Escape. En táctil no existe.
 * - Es una pista para quien mira; el nombre para el lector va en `aria-label`.
 */
export default function Tooltip({
  label,
  children,
  side = "bottom",
  cut = false,
}: {
  /** vacío: no hay aviso */
  label: string;
  children: React.ReactNode;
  side?: "top" | "bottom";
  /** solo si el texto no cabe entero */
  cut?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [open, setOpen] = useState(false);

  useEffect(() => () => clearTimeout(timer.current), []);

  const show = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(
      () => {
        const el = ref.current?.firstElementChild;
        if (el && (!cut || el.scrollWidth > el.clientWidth)) setOpen(true);
      },
      Date.now() - lastSeen < WARM ? 0 : WAIT,
    );
  };

  const hide = () => {
    clearTimeout(timer.current);
    if (open) lastSeen = Date.now();
    setOpen(false);
  };

  useLayoutEffect(() => {
    const box = tip.current;
    const r = ref.current?.firstElementChild?.getBoundingClientRect();
    if (!open || !box || !r) return;
    const { offsetWidth: w, offsetHeight: h } = box;
    const above = r.top - h - GAP;
    const below = r.bottom + GAP;
    const down = side === "bottom" ? below + h <= innerHeight - EDGE : above < EDGE;
    box.style.top = `${down ? below : above}px`;
    box.style.left = `${Math.max(EDGE, Math.min(r.left + r.width / 2 - w / 2, innerWidth - EDGE - w))}px`;
  }, [open, side, label]);

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    addEventListener("scroll", close, true);
    addEventListener("resize", close);
    addEventListener("keydown", esc);
    return () => {
      removeEventListener("scroll", close, true);
      removeEventListener("resize", close);
      removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <>
      <span
        ref={ref}
        onPointerEnter={(e) => e.pointerType === "mouse" && show()}
        onPointerLeave={hide}
        onPointerDown={hide}
        onFocus={(e) => e.target.matches(":focus-visible") && show()}
        onBlur={hide}
        className="contents"
      >
        {children}
      </span>

      {open &&
        label &&
        createPortal(
          <span
            ref={tip}
            role="tooltip"
            className="tooltip pointer-events-none fixed left-0 top-0 z-[95] w-max max-w-[220px] rounded-[6px] bg-surface-pill px-2 py-1 text-caption leading-snug text-content shadow-popover"
          >
            {label}
          </span>,
          document.body,
        )}
    </>
  );
}
