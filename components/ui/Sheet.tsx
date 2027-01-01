"use client";

import LayerLink from "@/components/ui/LayerLink";
import CloseButton from "@/components/ui/CloseButton";
import { MENU_ROW, useInMenu } from "@/components/ui/Popover";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, PresenceContext, motion, useMotionValue, useTransform, type PanInfo } from "framer-motion";
import { useDevice } from "@/hooks/useDevice";
import { useBackToClose } from "@/hooks/useBackToClose";
import { useKeyboardInset } from "@/hooks/useKeyboardInset";
import { useHydrated } from "@/hooks/useHydrated";

/**
 * The one way this app shows something on top of something else.
 *
 * On a phone it is a sheet that rises from the bottom and that you throw away
 * with your thumb; on a desktop it is a centred dialog. Same component, same
 * props, same call site — because the alternative is every feature growing its
 * own pair of overlays that drift apart.
 *
 * Why a sheet and not a modal on touch: it starts at the thumb, it keeps the
 * page visible behind it so you never lose your place, and the gesture that
 * dismisses it is the same one that scrolls it. That last part is the whole
 * trick — drag from the content when it is already scrolled to the top, and
 * the drag becomes a dismissal instead of a dead pull.
 *
 * Dismissal is by velocity OR distance, never distance alone: a fast flick is
 * a decision even if it only travelled 30px, and honouring it is most of what
 * makes a sheet feel attached to your hand.
 */

export type SheetProps = {
  open: boolean;
  onClose: () => void;
  /** shown in the header and announced to screen readers */
  title?: string;
  /** small print under the title — a handle, a count, a source */
  subtitle?: React.ReactNode;
  /** a single action in the header's trailing corner */
  action?: React.ReactNode;
  children: React.ReactNode;
  /**
   * How tall the sheet is on a phone. "auto" hugs its content (menus, confirms),
   * "tall" takes most of the screen (lists you browse), "full" takes all of it
   * (a flow you are inside of, like search). "page" es la pantalla entera, sin
   * esquinas ni nada asomando por detrás, y con su ✕: un sitio, no un recado.
   */
  size?: "auto" | "tall" | "full" | "page";
  /** en escritorio, casi la ventana entera: lo que se abre es el asunto, no un recado */
  wide?: boolean;
  /** desktop dialog width */
  width?: number;
  /** hide the header entirely; the content provides its own */
  bare?: boolean;
  /** el nombre del diálogo para quien lo escucha, cuando no hay título */
  label?: string;
  /**
   * Un «Listo» arriba a la derecha.
   *
   * Para las hojas donde lo que se hace es tocar cosas de una lista y cada
   * toque ya ha surtido efecto: no hay nada que confirmar, pero sí hace falta
   * una salida visible. Arrastrar hacia abajo y tocar fuera cierran también —
   * las dos funcionan desde siempre — pero un gesto que no está escrito en
   * ninguna parte no es una salida para quien no lo conoce.
   */
  done?: boolean;
  /** `clear`: lo de detrás se sigue viendo, apenas oscurecido */
  veil?: "full" | "clear";
};

const SPRING = { type: "spring" as const, damping: 34, stiffness: 380, mass: 0.85 };

export default function Sheet({
  open,
  onClose,
  title,
  subtitle,
  action,
  children,
  size = "tall",
  width = 460,
  wide = false,
  bare = false,
  label,
  done = false,
  veil = "full",
}: SheetProps) {
  const { isPhone } = useDevice();
  const titleId = useId();
  // «atrás» del sistema cierra la hoja, no la pantalla de debajo
  useBackToClose(open, onClose);

  /* fuera del árbol, colgada del body: abierta desde dentro de una caja con su
     propia capa (el «…» de un perfil), la barra de pestañas tapaba sus botones.
     El servidor no tiene body: allí, y en el primer render, no pinta nada */
  const hydrated = useHydrated();

  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  const [me] = useState(() => Symbol());
  useDialogFocus(panelRef, open && hydrated && !isPhone, me);

  // Escape closes, and while anything is open the page behind must not scroll
  // — on iOS a scrolling background under a sheet is the clearest possible
  // tell that this is a web page.
  useEffect(() => {
    if (!open) return;
    // con una hoja encima de otra, Escape cierra la de arriba y nada más
    stack.push(me);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && stack[stack.length - 1] === me) {
        e.preventDefault();
        // los demás que escuchan en window tampoco: es de esta hoja
        e.stopImmediatePropagation();
        closeRef.current();
      }
    };
    // a count, not a flag: with one sheet over another, closing the top one
    // must not hand the scroll back to the page under both
    const body = document.body;
    body.dataset.sheetOpen = String((Number(body.dataset.sheetOpen) || 0) + 1);
    window.addEventListener("keydown", onKey);
    return () => {
      const left = (Number(body.dataset.sheetOpen) || 1) - 1;
      if (left > 0) body.dataset.sheetOpen = String(left);
      else delete body.dataset.sheetOpen;
      window.removeEventListener("keydown", onKey);
      stack.splice(stack.indexOf(me), 1);
    };
  }, [open, me]);

  if (!hydrated) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          // cada una con su salida: al girar una tableta cambia de forma, y la
          // del teléfono se iría dejando su aviso pendiente (ver Inside)
          key={isPhone ? "telefono" : "escritorio"}
          role="dialog"
          aria-modal="true"
          aria-labelledby={title && !bare ? titleId : undefined}
          aria-label={!title || bare ? label : undefined}
          className="fixed inset-0 z-[70] flex"
          style={{ alignItems: isPhone ? "flex-end" : "center", justifyContent: "center" }}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
            // the room behind a dialog stops competing with it: dark enough
            // to sit under type, blurred enough that what is behind becomes
            // colour rather than content
            //
            // y sin arrastrar la página de debajo; con dos dedos sí se amplía
            className={`absolute inset-0 [touch-action:pinch-zoom] ${veil === "clear" ? "bg-ink/40" : "bg-ink/78 backdrop-blur-md"}`}
          />
          {isPhone ? (
            <PhoneSheet size={size} open={open} onClose={onClose}>
              <Inside>
                {!bare && (
                  <Header
                    id={titleId}
                    title={title}
                    subtitle={subtitle}
                    action={
                      action ??
                      (done ? (
                        <button
                          onClick={onClose}
                          className="pressable hit -mr-1 rounded-full px-3 py-1.5 text-sub font-medium text-paper transition-colors hover:bg-fill"
                        >
                          Listo
                        </button>
                      ) : undefined)
                    }
                    onClose={size === "page" ? onClose : undefined}
                    grabber={size !== "page"}
                    page={size === "page"}
                  />
                )}
                {children}
              </Inside>
            </PhoneSheet>
          ) : (
            <motion.div
              ref={panelRef}
              tabIndex={-1}
              initial={{ opacity: 0, y: 8, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.99 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              style={
                wide
                  ? {
                      width: "calc(100vw - 4rem)",
                      height: "calc(100dvh - 4rem - var(--player-h))",
                      // la barra de lo que suena se queda a la vista debajo
                      marginBottom: "var(--player-h)",
                    }
                  : { width, maxHeight: "min(78vh, 720px, 100vh - 2 * var(--player-h) - 24px)" }
              }
              /**
               * Square, black, and outlined by almost nothing.
               *
               * It was frosted glass for about ten minutes and the glass was
               * the problem: a translucent panel over a shelf of album covers
               * is a panel with somebody's artwork moving underneath the type.
               * Solid black gives the words a floor, lets the covers stay
               * exactly where they were, and needs no blur to hold them apart.
               *
               * What separates it from the page is then a single 5% hairline
               * and the shadow. In a room this dark that is enough — any more
               * outline and the edge becomes the loudest thing in a panel
               * whose job is to be quiet.
               */
              className={`relative flex flex-col overflow-hidden bg-ink shadow-overlay outline-none ring-1 ring-inset ${wide ? "ring-line" : "max-w-[92vw] ring-paper/[0.05]"}`}
            >
              {!bare && <Header id={titleId} title={title} subtitle={subtitle} action={action} onClose={onClose} />}
              {/* como en el teléfono: lo que no cabe se desplaza. Sin esto, de
                  98 ediciones se veían siete */}
              <div className="scroll-y flex min-h-0 flex-1 flex-col overflow-y-auto">
                <Inside>{children}</Inside>
              </div>
            </motion.div>
          )}
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/**
 * Lo de dentro no opina sobre cuándo se va la hoja.
 *
 * AnimatePresence espera a todo lo que se haya apuntado a la salida, y
 * framer-motion 11 no borra de la lista lo que se desmonta antes: bastaba con
 * que un `Segmented` moviera su pastilla (`layoutId`) para que la hoja, ya
 * cerrada, se quedara invisible delante de todo, comiéndose los toques. Solo
 * tienen que irse el panel y el fondo; al contenido se le corta el aviso.
 */
function Inside({ children }: { children: React.ReactNode }) {
  return <PresenceContext.Provider value={null}>{children}</PresenceContext.Provider>;
}

/** las hojas abiertas, de abajo arriba */
const stack: symbol[] = [];

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * El teclado, dentro del diálogo mientras está abierto.
 *
 * Al abrir, el foco entra (salvo que un campo ya lo haya pedido), el tabulador
 * da la vuelta sin salirse a la página de detrás y, al cerrar, vuelve a donde
 * estaba. Solo en escritorio: en un móvil devolverlo a un campo abriría el
 * teclado sin que nadie lo pidiera.
 */
function useDialogFocus(ref: React.RefObject<HTMLDivElement | null>, active: boolean, me: symbol) {
  useEffect(() => {
    const panel = ref.current;
    if (!active || !panel) return;
    const before = document.activeElement;
    if (!panel.contains(before)) panel.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || e.defaultPrevented) return;
      // con otra hoja encima, manda la de encima
      if (stack[stack.length - 1] !== me) return;
      const at = document.activeElement;
      const lost = !at || at === document.body;
      if (!lost && !panel.contains(at)) return;
      const stops = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (stops.length === 0) return e.preventDefault();
      const first = stops[0];
      const last = stops[stops.length - 1];
      // `lost`: el botón enfocado se desactivó («Guardar» mientras guarda)
      if (lost || (e.shiftKey ? at === first || at === panel : at === last)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      // si el foco ya está en otra parte a propósito, no se le quita
      const at = document.activeElement;
      if (before instanceof HTMLElement && before.isConnected && (!at || at === document.body || panel.contains(at)))
        before.focus({ preventScroll: true });
    };
  }, [active, ref, me]);
}

/**
 * The phone half: a real gesture, not a modal with rounded corners.
 *
 * The sheet follows the finger 1:1 downward and resists upward (there is
 * nothing above it to reveal, so pulling up should feel like pulling on a
 * fixed object). The backdrop fades with the travel, so a half-finished drag
 * shows you exactly how far from dismissal you are and lets you change your
 * mind — the feedback a plain "swipe down to close" never gives.
 */
function PhoneSheet({
  size,
  open,
  onClose,
  children,
}: {
  size: "auto" | "tall" | "full" | "page";
  /** falso mientras sale: deja de escuchar al teclado en cuanto se cierra */
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const y = useMotionValue(0);
  const dim = useTransform(y, [0, 260], [1, 0.4]);
  // the keyboard covers the bottom of the screen without resizing it (Android's
  // default): the sheet stands on top of it, so its button stays in reach
  const keyboard = useKeyboardInset(open);
  const scrollRef = useRef<HTMLDivElement>(null);
  /**
   * Con el teclado arriba, el campo a la vista.
   *
   * La hoja sube y encoge, pero su contenido se desplaza por dentro: un campo
   * al final de una lista larga («Rack nuevo», debajo de todos tus racks) se
   * quedaba fuera de la parte visible, debajo del teclado, aunque la hoja ya
   * hubiera subido. El navegador lo había colocado antes de que la hoja
   * encogiera; aquí se vuelve a colocar después.
   */
  useEffect(() => {
    if (!keyboard) return;
    const frame = requestAnimationFrame(() => {
      const el = document.activeElement;
      if (el instanceof HTMLElement && scrollRef.current?.contains(el)) {
        // el campo y lo que va con él (el botón de crear de su misma fila)
        (el.closest("form") ?? el).scrollIntoView({ block: "nearest" });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [keyboard]);
  // dragging is only allowed to start when the content is at its top; otherwise
  // the gesture belongs to the list and stealing it makes scrolling feel broken
  const [atTop, setAtTop] = useState(true);

  /**
   * El gesto, para la hoja y no para el navegador.
   *
   * Lo de dentro se desplaza, así que el navegador se quedaba con cualquier
   * dedo que bajara, también arriba del todo, donde no hay nada que
   * desplazar: cancelaba el arrastre y la hoja no se cerraba tirando de ella
   * (con ratón sí, y por eso no se veía). Se le quita solo ese gesto: hacia
   * abajo y con la lista en su principio.
   */
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let from: { x: number; y: number } | null = null;
    /** se decide con el primer movimiento y vale hasta levantar el dedo */
    let ours: boolean | null = null;
    const start = (e: TouchEvent) => {
      ours = null;
      // con la pantalla ampliada, un dedo mueve lo ampliado: es del navegador
      const zoomed = (window.visualViewport?.scale ?? 1) > 1.01;
      from = e.touches.length === 1 && !zoomed ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    };
    const move = (e: TouchEvent) => {
      if (!from) return;
      if (ours === null) {
        const dx = e.touches[0].clientX - from.x;
        const dy = e.touches[0].clientY - from.y;
        // un primer píxel de lado no decide nada
        if (dy === 0 && Math.abs(dx) < 4) return;
        ours = dy > 0 && dy >= Math.abs(dx) && atItsTop(e.target, el);
      }
      if (ours && e.cancelable) e.preventDefault();
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
    };
  }, []);

  const onScroll = useCallback(() => {
    setAtTop((scrollRef.current?.scrollTop ?? 0) <= 0);
  }, []);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const far = info.offset.y > 130;
    const fast = info.velocity.y > 520;
    if (far || fast) onClose();
  };

  const page = size === "page";
  const room = page ? `calc(100dvh - ${keyboard}px)` : `calc(100dvh - var(--safe-top) - 8px - ${keyboard}px)`;
  const height = page || size === "full" ? room : size === "tall" ? `min(88dvh, 760px, ${room})` : undefined;

  return (
    <motion.div
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      exit={{ y: "100%" }}
      transition={SPRING}
      style={{ y, height, maxHeight: room, marginBottom: keyboard, opacity: dim }}
      /* `drag` no cambia nunca mientras la hoja está abierta: lo que cambia es
         si escucha. Al quitarlo, framer-motion desmonta una pieza que ya se
         había apuntado a la salida y no la borra de la lista (use-presence no
         devuelve la baja), así que AnimatePresence la espera para siempre: la
         hoja cerrada se quedaba invisible, comiéndose los toques hasta
         recargar (ver Inside). Lo vigila una regla de eslint.config.mjs. */
      drag="y"
      dragListener={atTop}
      dragDirectionLock
      // no travel upward, and a soft ceiling so a hard pull still shows life
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0.02, bottom: 0.9 }}
      onDragEnd={onDragEnd}
      className={`relative flex w-full flex-col overflow-hidden ${
        page ? "bg-surface" : "rounded-t-sheet border-t border-line-overlay bg-surface-raised shadow-overlay"
      }`}
    >
      <div ref={scrollRef} onScroll={onScroll} className="scroll-y flex min-h-0 flex-1 flex-col">
        {children}
        {/* the home indicator is not a place to put a button (with the
            keyboard up it is under the keys, so there is nothing to clear) */}
        <div style={{ height: keyboard ? 0 : "var(--safe-bottom)" }} className="shrink-0" />
      </div>
    </motion.div>
  );
}

/** nada por encima que desplazar, ni en la hoja ni en lo que haya bajo el dedo */
function atItsTop(target: EventTarget | null, sheet: HTMLElement) {
  for (let el = target instanceof Element ? target : null; el; el = el.parentElement) {
    if (el.scrollTop > 0) return false;
    if (el === sheet) break;
  }
  return true;
}

function Header({
  id,
  title,
  subtitle,
  action,
  onClose,
  grabber = false,
  page = false,
}: {
  id: string;
  title?: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  onClose?: () => void;
  grabber?: boolean;
  /** la pantalla entera: deja sitio a la hora y la batería */
  page?: boolean;
}) {
  return (
    /* Un filete bajo la cabecera, y aire suficiente.
       Sin él el título de la hoja se lee como una fila más de la lista que hay
       debajo — misma medida, mismo peso, misma sangría — y «Guardar en» pasaba
       por ser el nombre de un rack. Es la única línea de la hoja que no es una
       opción, así que tiene que verse que no lo es. */
    <div 
      style={page ? { paddingTop: "calc(var(--safe-top) + 6px)" } : undefined}
      className={`sticky top-0 z-10 shrink-0 border-b border-line backdrop-blur-sm ${page ? "bg-surface/95" : "bg-surface-raised/95"}`}
    >
      {grabber && (
        <div className="flex justify-center pb-1 pt-2.5">
          <span className="sheet-grabber" aria-hidden />
        </div>
      )}
      {(title || action || onClose) && (
        <div className={`flex min-h-14 justify-between gap-4 px-5 pb-3 pt-2 ${subtitle ? "items-start pt-3.5" : "items-center"}`}>
          <div className="min-w-0">
            {title && (
              <h2 id={id} className="truncate text-heading font-medium leading-tight text-paper">
                {title}
              </h2>
            )}
            {subtitle && <div className="mt-0.5 text-sub text-content-muted">{subtitle}</div>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {action}
            {onClose && (
              <CloseButton onClick={onClose} className="-mr-1.5 -mt-0.5" />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** A row inside a sheet: the touch-sized unit every menu is built from. */
export function SheetRow({
  icon,
  label,
  detail,
  danger = false,
  disabled = false,
  checked,
  onClick,
  href,
}: {
  icon?: React.ReactNode;
  label: string;
  detail?: React.ReactNode;
  danger?: boolean;
  /** se lee, pero no hay nada que abrir */
  disabled?: boolean;
  /** en una lista de la que se elige una: si es esta */
  checked?: boolean;
  onClick?: () => void;
  href?: string;
}) {
  /**
   * An inset row, so the highlight is a shape and not a stripe.
   *
   * Full-bleed rows make the hover state a band running wall to wall, which
   * belongs to a table. Inset by the panel's own padding and rounded to match
   * it, the highlight becomes an object the size of the thing you are pointing
   * at — which is what makes a menu feel like it is made of pieces rather than
   * printed on a page.
   */
  /* py-3.5 rather than py-3, and a wider gap: a menu row is a target for a
     thumb before it is a line of a list, and 48px is where one stops being a
     coin toss. */
  // dentro de un menú con ratón, la misma fila en su talla compacta
  const compact = useInMenu();
  const cls = `pressable ${
    compact
      ? `nest-gap-1.5 mx-1.5 !w-[calc(100%-0.75rem)] ${MENU_ROW} focus-visible:bg-fill`
      : "nest-gap-2 mx-2 flex w-[calc(100%-1rem)] items-center gap-4 rounded-in px-3.5 py-3.5 text-left text-body transition-colors"
  } ${
    disabled ? "text-content-muted" : danger ? "text-danger hover:bg-danger/10" : "text-content/90 hover:bg-fill"
  }`;
  const inner = (
    <>
      {icon && <span className={`flex h-5 shrink-0 ${compact ? "w-7" : "w-5"} items-center justify-center text-content-muted`}>{icon}</span>}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {detail && <span className={`max-w-[45%] shrink-0 truncate ${compact ? "text-caption" : "text-sub"} text-content-muted`}>{detail}</span>}
      {checked !== undefined && <Tick on={checked} />}
    </>
  );
  if (href) {
    return (
      // una fila de hoja que lleva a otra página: la hoja sale antes del historial
      <LayerLink href={href} onNavigate={onClick} className={cls}>
        {inner}
      </LayerLink>
    );
  }
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={checked} className={cls}>
      {inner}
    </button>
  );
}

/** La marca de lo elegido, fina y siempre en la misma columna, esté o no. */
export const Tick = ({ on }: { on: boolean }) => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden className={`shrink-0 ${on ? "" : "invisible"}`}>
    <path d="M2 6.4 L4.6 9 L10 3.2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
