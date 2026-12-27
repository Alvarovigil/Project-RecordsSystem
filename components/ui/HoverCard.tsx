"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** hay que pararse en la fila: pasar por encima no abre nada */
const DWELL = 450;
/** con una ya abierta, la de al lado casi al momento… */
const SWAP = 90;
/** …y antes de que la primera se vaya: al salir hay tiempo de cruzar hasta ella */
const BRIDGE = 180;
/** lo que se espera, como mucho, a que las portadas estén listas */
const PATIENCE = 700;
/** lo que tarda en irse */
const FADE = 110;

/** la que está a la vista: la siguiente la aguanta hasta poder sustituirla */
let shown: { close: (now?: boolean) => void; keep: () => void; leave: () => void } | null = null;

/** pedidas al entrar en la fila: cuando sale la tarjeta ya se pueden pintar */
const ready = (images: string[]) =>
  Promise.race([
    Promise.all(
      images.map((src) => {
        const img = new Image();
        img.src = src;
        return img.decode().catch(() => {});
      }),
    ),
    new Promise((done) => setTimeout(done, PATIENCE)),
  ]);

/**
 * Lo que hay detrás de una fila, al pararse en ella con el ratón.
 *
 * Sale a la izquierda de la fila (a la derecha si no cabe) y se puede entrar en
 * ella. Es un adelanto: con el dedo no existe, y lo que enseñe tiene que
 * poder verse también de otra manera.
 *
 * La animación es de CSS a propósito: framer-motion, al acabar, dejaba un
 * fotograma con la opacidad de partida, y en una tarjeta que sale tantas veces
 * eso es un parpadeo.
 *
 * La fila sabe que está abierta con `group-data-[open]/peek`.
 */
export default function HoverCard({
  card,
  images,
  children,
  width = 300,
}: {
  /** nada: la fila se queda sin tarjeta */
  card: ((close: () => void) => React.ReactNode) | null;
  /** lo que tiene que estar cargado antes de enseñarla */
  images: string[];
  children: React.ReactNode;
  width?: number;
}) {
  const row = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** cada intento de abrir; salir de la fila anula el que esté en marcha */
  const turn = useRef(0);
  const [phase, setPhase] = useState<"closed" | "open" | "closing">("closed");
  /** ha sustituido a otra que estaba a la vista: se cambia, no se vuelve a entrar */
  const [swapped, setSwapped] = useState(false);
  const [at, setAt] = useState<{ top: number; left: number; origin: string } | null>(null);
  const open = phase === "open";

  const close = useCallback((now = false) => {
    turn.current += 1;
    clearTimeout(timer.current);
    setPhase((was) => (now || was === "closed" ? "closed" : "closing"));
  }, []);

  const show = () => {
    clearTimeout(timer.current);
    if (open || !card) return;
    const mine = ++turn.current;
    const loaded = ready(images);
    shown?.keep();
    timer.current = setTimeout(
      async () => {
        await loaded;
        if (mine !== turn.current) return;
        const other = shown;
        other?.close(true);
        shown = {
          close,
          keep: () => clearTimeout(timer.current),
          leave: () => {
            clearTimeout(timer.current);
            timer.current = setTimeout(() => close(), BRIDGE);
          },
        };
        setSwapped(other !== null);
        setPhase("open");
      },
      shown ? SWAP : DWELL,
    );
  };
  const leave = () => {
    clearTimeout(timer.current);
    if (!open) turn.current += 1;
    // también si esta fila solo se cruzaba, camino de la tarjeta que ya se ve
    shown?.leave();
  };

  useEffect(() => {
    if (phase !== "closing") return;
    const gone = setTimeout(() => setPhase("closed"), FADE);
    return () => clearTimeout(gone);
  }, [phase]);

  useLayoutEffect(() => {
    if (!open || !row.current || !box.current) return;
    const r = row.current.getBoundingClientRect();
    const h = box.current.offsetHeight;
    const left = r.left - width - 8;
    const fits = left >= 12;
    setAt({
      top: Math.max(12, Math.min(r.top + r.height / 2 - h / 2, window.innerHeight - h - 12)),
      left: fits ? left : Math.min(r.right + 8, window.innerWidth - width - 12),
      origin: fits ? "right center" : "left center",
    });
  }, [open, width]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    // la fila se mueve y la tarjeta no: mejor cerrarla que dejarla señalando a otra
    const away = () => close();
    document.addEventListener("scroll", away, true);
    window.addEventListener("resize", away);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("scroll", away, true);
      window.removeEventListener("resize", away);
      window.removeEventListener("keydown", onKey);
      if (shown?.close === close) shown = null;
    };
  }, [open, close]);
  useEffect(
    () => () => {
      turn.current += 1;
      clearTimeout(timer.current);
    },
    [],
  );

  return (
    /* La tarjeta cuelga del body, pero para React sigue dentro de esta caja:
       entrar en ella cuenta como no haber salido. */
    <div
      ref={row}
      data-open={open || undefined}
      className="group/peek"
      onPointerEnter={(e) => e.pointerType === "mouse" && show()}
      onPointerLeave={leave}
      onFocus={(e) => e.target.matches(":focus-visible") && show()}
      onBlur={leave}
    >
      {children}
      {phase !== "closed" &&
        card &&
        createPortal(
          <div
            ref={box}
            // el foco se queda en la ficha, que es donde se sigue
            onMouseDown={(e) => e.preventDefault()}
            style={{
              width,
              top: at?.top ?? 0,
              left: at?.left ?? 0,
              transformOrigin: at?.origin,
              visibility: at ? "visible" : "hidden",
              transitionDuration: `${FADE}ms`,
            }}
            className={`fixed z-[76] rounded-[3px] bg-ink p-4 shadow-popover ring-1 ring-inset ring-line-strong transition-opacity ease-out ${
              open ? "" : "pointer-events-none opacity-0"
            } ${swapped ? "" : "peek-in"}`}
          >
            {card(() => close(true))}
          </div>,
          document.body,
        )}
    </div>
  );
}
