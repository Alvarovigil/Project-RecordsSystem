"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Sheet from "@/components/ui/Sheet";
import { useDevice } from "@/hooks/useDevice";
import { useBackToClose, useLayerAddress } from "@/hooks/useBackToClose";

import PlayerBar from "@/components/app/PlayerBar";
import { useRecordLayer } from "@/lib/record-layer";
import RetryImg from "@/components/ui/RetryImg";
import type { Steps } from "@/lib/steps";
/**
 * La superficie sobre la que vive un disco. Cualquier disco.
 *
 * En el móvil es una pantalla: fija, a sangre, un solo scroll y ningún gesto
 * propio. Un disco no es una ojeada a algo que hay detrás, es aquello que has
 * ido a mirar — y la pantalla completa lo dice. En escritorio es el diálogo de
 * la aplicación, porque allí la estantería alrededor es el contexto y quitarla
 * entera sería un robo.
 *
 * Esto lo usan las dos pantallas de disco, la del que tienes y la del que
 * acabas de encontrar en el buscador, en el escáner o en Explorar. Aquella
 * abría una pestaña a media altura y esta una pantalla: el mismo objeto
 * entrando por dos puertas distintas, y la pestaña haciendo que un disco
 * encontrado pareciera una consulta.
 *
 * (El emparejamiento arrastrar-y-hacer-scroll es también lo que congelaba la
 * hoja anterior en iOS: el gesto de tirar y el de desplazar son el mismo hasta
 * que uno gana, y cuando ganaba el que no era la página dejaba de responder.)
 */
export default function RecordScreen({
  open,
  onClose,
  label,
  recordId,
  steps,
  address = null,
  page = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** el nombre del diálogo para quien escucha la página: «Tusk, de Fleetwood Mac» */
  label?: string;
  /** qué disco es, con el id con el que suena */
  recordId?: string;
  /** los discos de al lado: con teclado, ← y → */
  steps?: Steps;
  /** su enlace, si lo tiene: el que se ve en la barra mientras está abierto */
  address?: string | null;
  /** la página de su enlace: la misma pantalla, sin nada debajo que tapar */
  page?: boolean;
  children: React.ReactNode;
}) {
  const { isPhone, measured } = useDevice();
  // otro disco en la misma ficha se empieza a leer por arriba
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scroller.current?.scrollTo(0, 0);
  }, [recordId]);
  const side = useRef(steps);
  useEffect(() => {
    side.current = steps;
  });
  useEffect(() => {
    if (!open || isPhone || page) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      const go = e.key === "ArrowLeft" ? side.current?.prev : e.key === "ArrowRight" ? side.current?.next : null;
      if (!go) return;
      // solo si la ficha es lo de arriba, y nadie está escribiendo en ella
      const mine = scroller.current?.closest('[role="dialog"]');
      const on = e.target as HTMLElement;
      if ([...document.querySelectorAll('[role="dialog"]')].at(-1) !== mine) return;
      if (on !== document.body && !mine?.contains(on)) return;
      if (on.matches("input,textarea,select,[contenteditable]")) return;
      e.preventDefault();
      go();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, isPhone, page]);
  // «atrás» del sistema cierra el disco y te deja donde estabas. En
  // escritorio la hoja ya lo hace por su cuenta (Sheet), así que aquí solo
  // cuenta la pantalla del teléfono: dos entradas por un mismo disco
  // obligarían a pulsar atrás dos veces.
  useBackToClose(isPhone && open && !page, onClose);
  useLayerAddress(open && !page ? address : null);
  useRecordLayer(open && !page, recordId ?? null);

  if (page)
    return (
      <main
        aria-label={label}
        /* sin medir se pinta la de escritorio: en un teléfono, mejor nada que
           dos columnas durante un instante */
        className={`bg-ink text-paper ${measured ? "" : "max-md:invisible"} ${
          isPhone ? "min-h-screen-d overflow-x-clip pb-chrome" : "record-in-page"
        }`}
        style={isPhone ? { paddingTop: "var(--safe-top)" } : undefined}
      >
        {isPhone ? (
          children
        ) : (
          <div ref={scroller} data-scrollable className="record-dialog scroll-y h-full overflow-y-auto ring-1 ring-inset ring-line">
            {children}
          </div>
        )}
      </main>
    );

  if (!isPhone) {
    return (
      <Sheet open={open} onClose={onClose} size="tall" bare wide label={label || "Disco"}>
        {/* El diálogo es una caja fija con el desbordamiento oculto, así que el
            cuerpo tiene que hacer su propio scroll: si no, todo lo que pase de
            su alto sencillamente no se alcanza.
            `record-dialog` pone la portada a un lado y la ficha al otro
            (globals.css). */}
        <div ref={scroller} data-scrollable className="record-dialog scroll-y min-h-0 flex-1 overflow-y-auto">{children}</div>
      </Sheet>
    );
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={label || "Disco"}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          /* Por debajo de la capa de diálogos (70), no por encima: esto es una
             pantalla, y todo lo que se abre desde ella — guardar, compartir,
             confirmar un borrado — es una hoja que tiene que caer encima. */
          /* El marco y el scroller son dos elementos a propósito: el padding
             de las áreas seguras no retiene nada dentro de una caja que se
             desplaza, y el contenido acaba pintando bajo el reloj. El inset es
             del marco, que no se mueve. */
          /* Negro, no el gris elevado: esta pantalla no está encima de nada, y
             cualquier gris detrás compite con la portada. */
          className="fixed inset-0 z-[60] flex flex-col bg-ink"
          style={{ paddingTop: "var(--safe-top)", paddingBottom: "var(--safe-bottom)" }}
        >
          <div ref={scroller} className="scroll-y min-h-0 flex-1 overflow-y-auto">{children}</div>
          {/* lo que suena sigue a mano: esta pantalla tapa la barra de siempre */}
          <PlayerBar className="relative shrink-0" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Si la portada ya se ha ido hacia arriba.
 *
 * Se lee con un observador sobre un centinela y no comparando desplazamientos:
 * un número contra un umbral parpadea justo en el momento en que un dedo lo
 * mantiene quieto en el punto de cruce. Y una banda en vez de una línea, por lo
 * mismo.
 */
export function useScrolledPast(active: boolean) {
  const sentinel = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  // al medirse el aparato la pantalla se vuelve a montar, con otro centinela
  const { isPhone } = useDevice();

  useEffect(() => {
    const el = sentinel.current;
    if (!active || !el) return;
    const io = new IntersectionObserver(
      ([e]) => setScrolled(e.boundingClientRect.top < 0 ? true : !e.isIntersecting),
      // la altura de la barra: llega exactamente cuando el centinela pasa bajo ella
      { rootMargin: "-64px 0px 0px 0px", threshold: [0, 1] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [active, isPhone]);

  return { sentinel, scrolled };
}

/**
 * La barra de arriba de un disco, y es la misma que el reproductor del pie.
 *
 * Había dos diseños para un mismo objeto: abajo una funda cuadrada con el
 * artista en versalitas mono y un círculo perfilado para reproducir; arriba una
 * miniatura redondeada, caja baja y un círculo relleno. Los dos estaban bien y
 * juntos decían que la aplicación la habían hecho dos personas.
 *
 * Altura fija desde el principio: nada crece, así que nada oscila, y el nombre
 * del disco llega al hueco que ya ocupaba el botón de volver en lugar de colgar
 * de una segunda barra. Cristal propio y no tinta plana, porque debajo se mueve
 * la portada y una barra sólida sería una tapa.
 */
export function RecordTopBar({
  onClose,
  cover,
  title,
  artist,
  scrolled,
  trailing,
  onMenu,
  back,
  steps,
}: {
  onClose: () => void;
  cover: string;
  title: string;
  artist?: string | null;
  scrolled: boolean;
  /** el transporte, donde hay algo que reproducir */
  trailing?: React.ReactNode;
  /**
   * Los tres puntos de la esquina.
   *
   * Aquí van las cosas que se le hacen a la ficha y no al disco: corregir la
   * portada cuando la que sale no es la que tienes, avisar de algo que está
   * mal, y lo que venga. Arriba a la derecha porque es donde vive ese menú en
   * cualquier aplicación, y separado de la botonera de abajo — que es lo que
   * se hace *con* el disco: escucharlo, guardarlo, compartirlo.
   */
  onMenu?: () => void;
  /** se ha llegado aquí desde otro disco: volver a ese, y no cerrar */
  back?: { title: string; onBack: () => void } | null;
  /** anterior y siguiente, donde la ficha se ha abierto desde una lista */
  steps?: Steps;
}) {
  const { isPhone } = useDevice();
  // en el teléfono la flecha es la salida; en escritorio, solo el camino de vuelta
  const arrow = back ?? (isPhone ? { title: "", onBack: onClose } : null);
  return (
    <div className="record-topbar sticky top-0 z-30 h-16">
      <div
        className={`absolute inset-0 transition-opacity duration-base ease-out ${
          scrolled ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="absolute inset-0 bg-ink/88 backdrop-blur-2xl" />
        <div className="absolute inset-x-0 bottom-0 h-px bg-line" />
      </div>

      <div className="relative flex h-16 items-center gap-3 px-4">
        {arrow && (
        <button
          onClick={arrow.onBack}
          aria-label={back ? `Volver a ${back.title}` : "Cerrar"}
          title={back ? `Volver a ${back.title}` : undefined}
          className="pressable hit flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink/38 text-paper backdrop-blur-xl transition-colors hover:bg-ink/60"
        >
          <svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden>
            <path
              d="M11.5 3.5 L5.5 9 L11.5 14.5"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        )}

        {/* Cuando la portada se ha ido, el título y el transporte vienen
            contigo: tener que subir hasta arriba para darle al play es la
            razón por la que la gente cierra estas pantallas. */}
        <div
          // mientras no se ve, tampoco se llega a él con el tabulador
          inert={!scrolled}
          className={`flex min-w-0 flex-1 items-center gap-3 transition-[opacity,transform] duration-base ease-out ${
            scrolled ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-1.5 opacity-0"
          }`}
        >
          {/* Si no caben la miniatura y unas letras del título (letra al
              130 % en un teléfono estrecho), la miniatura baja a una segunda
              fila que no se ve y el título se queda con su sitio. Va al revés
              en el código para que lo que salte sea la miniatura y no el
              título; en pantalla el orden es el de siempre. */}
          <span className="flex h-10 min-w-0 flex-1 flex-row-reverse flex-wrap content-start items-center gap-x-3 overflow-hidden">
            {/* tan alto como la barra: así la fila de abajo empieza fuera */}
            <span className="flex h-10 min-w-0 grow basis-24 flex-col justify-center">
              <span className="block truncate text-sub text-paper">{title}</span>
              {artist && (
                <span className="block truncate text-caption text-content-secondary">
                  {artist}
                </span>
              )}
            </span>
            {/* cuadrada y sin redondear, como la del reproductor: una funda es cuadrada */}
            <span className="record-bar-cover h-10 w-10 shrink-0 overflow-hidden bg-paper/[0.06]">
              <RetryImg src={cover} alt="" className="h-full w-full object-cover" />
            </span>
          </span>
          {trailing}
        </div>

        {onMenu && (
          <button
            onClick={onMenu}
            aria-label="Más opciones"
            data-coach="record-menu"
            className="pressable hit flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink/38 text-paper backdrop-blur-xl transition-colors hover:bg-ink/60"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
              <circle cx="8" cy="3.4" r="1.25" fill="currentColor" />
              <circle cx="8" cy="8" r="1.25" fill="currentColor" />
              <circle cx="8" cy="12.6" r="1.25" fill="currentColor" />
            </svg>
          </button>
        )}

        {!isPhone && steps && (
          <>
            <StepButton label="Disco anterior" d="M11.5 3.5 L5.5 9 L11.5 14.5" go={steps.prev} />
            <StepButton label="Disco siguiente" d="M6.5 3.5 L12.5 9 L6.5 14.5" go={steps.next} />
          </>
        )}

        {(!isPhone || back) && (
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="pressable hit flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink/38 text-paper backdrop-blur-xl transition-colors hover:bg-fill"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
              <path d="M2.5 2.5 L11.5 11.5 M11.5 2.5 L2.5 11.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}

/** En el extremo se apaga pero no se va: el otro no cambia de sitio bajo el ratón. */
function StepButton({ label, d, go }: { label: string; d: string; go: (() => void) | null }) {
  return (
    <button
      onClick={() => go?.()}
      aria-disabled={!go}
      aria-label={label}
      title={label}
      className={`hit flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-paper transition-[background-color,opacity] ${
        go ? "pressable hover:bg-fill" : "cursor-default opacity-30"
      }`}
    >
      <svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden>
        <path d={d} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
