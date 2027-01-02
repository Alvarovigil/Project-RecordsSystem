"use client";

import { AnimatePresence, motion } from "framer-motion";
import { createContext, useContext, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useHydrated } from "@/hooks/useHydrated";

/** la raya entre dos grupos de un menú: de lado a lado, como las de una ficha */
export const MenuRule = () => <div aria-hidden className="-mx-1.5 my-1.5 border-t border-line" />;

/**
 * La fila de todos los menús con ratón: baja, con su resaltado dentro del
 * panel. `SheetRow` la usa sola cuando está dentro de uno. Con el dedo
 * (tableta), 44 px.
 */
export const MENU_ROW =
  "flex h-9 w-full items-center gap-2.5 rounded-in px-2.5 text-left text-sub transition-colors duration-fast focus-visible:outline-none [@media(pointer:coarse)]:h-11";

const InMenu = createContext(false);
/** esto se está pintando dentro de un menú, y no de una hoja */
export const useInMenu = () => useContext(InMenu);

/** separación con el botón, y con el borde de la ventana */
const GAP = 8;
const EDGE = 12;

/**
 * Un menú que sale de su botón, para cuando hay ratón.
 *
 * La base de todos: superficie, sombra, entrada, sitio y teclado. Sin aro,
 * con rayas de lado a lado entre grupos. Lo que se pulsa, redondeado y con 6 px
 * alrededor, y el panel sigue esa curva en paralelo (`nest-menu`): las palabras
 * caen a 16 px del borde. En el teléfono las opciones van en una hoja; aquí, al
 * lado de lo que se ha pulsado.
 *
 * Con `place` se coloca solo: debajo del botón, encima si no cabe, y sin
 * salirse de la ventana; cuelga de la página, así que ningún panel con
 * desplazamiento lo corta. Quien tenga un sitio propio lo dice con `style`.
 *
 * Flechas, Inicio y Fin recorren las filas y las letras saltan a la que empieza
 * así. Abierto con el teclado, aparece sin animación.
 */
export default function Popover({
  open,
  onClose,
  anchor,
  label,
  place,
  inset = 0,
  role = "group",
  className = "",
  style,
  onEscape,
  children,
}: {
  open: boolean;
  onClose: () => void;
  anchor: React.RefObject<HTMLButtonElement | null>;
  label: string;
  /** a qué lado del botón se alinea */
  place?: "start" | "end";
  /** cuánto sobresale de ese lado, para que caigan en línea las palabras y no los bordes */
  inset?: number;
  /** `listbox`: se elige una de las filas; el tabulador sale del menú */
  role?: "group" | "listbox";
  className?: string;
  style?: React.CSSProperties;
  /** un paso atrás dentro del menú; si dice que sí, no se cierra */
  onEscape?: () => boolean;
  children: React.ReactNode;
}) {
  const hydrated = useHydrated();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  const escape = useRef(onEscape);
  useEffect(() => {
    close.current = onClose;
    escape.current = onEscape;
  });

  useLayoutEffect(() => {
    const el = box.current;
    if (!open || !place || !el) return;
    const put = () => {
      const button = anchor.current?.getBoundingClientRect();
      if (!button) return;
      const { innerWidth: w, innerHeight: h } = window;
      const read = el.scrollTop;
      el.style.maxHeight = "";
      const need = el.offsetHeight;
      const below = h - button.bottom - GAP - EDGE;
      const above = button.top - GAP - EDGE;
      const up = need > below && above > below;
      const wide = el.offsetWidth;
      const x = place === "start" ? button.left - inset : button.right + inset - wide;
      el.style.left = `${Math.max(EDGE, Math.min(w - EDGE - wide, x))}px`;
      el.style.top = up ? "auto" : `${button.bottom + GAP}px`;
      el.style.bottom = up ? `${h - button.top + GAP}px` : "auto";
      el.style.maxHeight = `${Math.max(120, up ? above : below)}px`;
      el.scrollTop = read;
      el.style.transformOrigin = `${up ? "bottom" : "top"} ${place === "start" ? "left" : "right"}`;
    };
    put();
    // se mueve con su botón si lo que se desplaza lo lleva dentro
    const onScroll = (e: Event) => {
      if (e.target instanceof Node && e.target.contains(anchor.current)) put();
    };
    const resized = new ResizeObserver(put);
    resized.observe(el);
    window.addEventListener("resize", put);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      resized.disconnect();
      window.removeEventListener("resize", put);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, place, inset, anchor, hydrated]);

  useEffect(() => {
    if (!open) return;
    const button = anchor.current;
    const rows = () =>
      [...(box.current?.querySelectorAll<HTMLElement>("a[href],button:not([disabled])") ?? [])].filter(
        (el) => el.offsetParent !== null,
      );
    const start = box.current?.querySelector<HTMLElement>("[aria-selected=true]") ?? rows()[0];
    start?.focus({ preventScroll: true });
    start?.scrollIntoView({ block: "nearest" });

    let typed = "";
    let last = 0;
    const outside = (e: PointerEvent) => {
      const at = e.target as Node;
      if (!box.current?.contains(at) && !button?.contains(at)) close.current();
    };
    // antes que nadie: con una ficha debajo, Escape cierra solo el menú
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (escape.current?.()) return;
        close.current();
        button?.focus({ preventScroll: true });
        return;
      }
      const at = document.activeElement as HTMLElement | null;
      if (!at || !box.current?.contains(at) || at.matches("input,textarea,select")) return;
      if (e.key === "Tab") {
        if (role !== "listbox") return;
        // sin frenarlo: desde el botón, pasa a lo siguiente
        close.current();
        button?.focus({ preventScroll: true });
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const list = rows();
      const i = list.indexOf(at);
      let to: HTMLElement | undefined;
      if (e.key === "ArrowDown") to = list[(i + 1) % list.length];
      else if (e.key === "ArrowUp") to = list[(i - 1 + list.length) % list.length];
      else if (e.key === "Home") to = list[0];
      else if (e.key === "End") to = list[list.length - 1];
      else if (e.key.length === 1 && (e.key !== " " || (typed && e.timeStamp - last < 600))) {
        // la misma letra otra vez pasa a la siguiente; varias seguidas, afinan
        typed = e.timeStamp - last < 600 && typed !== plain(e.key) ? typed + plain(e.key) : plain(e.key);
        last = e.timeStamp;
        const from = typed.length > 1 ? i : i + 1;
        to = [...list.slice(from), ...list.slice(0, from)].find((el) => plain(el.innerText.trim()).startsWith(typed));
      } else return;
      e.preventDefault();
      e.stopImmediatePropagation();
      to?.focus({ preventScroll: true });
      to?.scrollIntoView({ block: "nearest" });
    };
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open, anchor, role]);

  // el menú de la cuenta también lo pinta el servidor, que no tiene página donde colgarlo
  if (!hydrated) return null;
  const quiet =
    open &&
    (matchMedia("(prefers-reduced-motion: reduce)").matches || Boolean(document.activeElement?.matches(":focus-visible")));
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={box}
          role={role}
          aria-label={label}
          initial={quiet ? false : { opacity: 0, transform: "scale(0.97)" }}
          animate={{ opacity: 1, transform: "scale(1)" }}
          exit={{ opacity: 0, transform: "scale(0.98)", transition: { duration: 0.1 } }}
          transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
          style={style}
          className={`fixed z-[76] nest-menu bg-surface-overlay shadow-popover outline-none ${
            place ? "scroll-y overflow-y-auto overscroll-contain" : ""
          } ${className}`}
        >
          <InMenu.Provider value>{children}</InMenu.Provider>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
