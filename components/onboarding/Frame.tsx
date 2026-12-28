"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "framer-motion";
import Button from "@/components/ui/Button";
import { PANEL } from "./Entry";
import { useKeyboardInset } from "@/hooks/useKeyboardInset";

const OUT = [0.16, 1, 0.3, 1] as const;

export type Page = {
  /** qué paso es: al cambiar, se va el que estaba y entra este */
  id: string;
  title: string;
  note?: string;
  /** lo que se elige son muchas piezas sueltas: el botón, más separado que de un campo */
  airy?: boolean;
  /** lleva el logo en grande, encima del título */
  logo?: boolean;
  /** los pasos de portadas piden más sitio */
  wide?: boolean;
  /**
   * Dónde va el botón. En el teléfono, abajo y siempre a mano; en un ordenador,
   * justo debajo de lo que se está rellenando, salvo en las listas largas.
   */
  button?: "always" | "wide" | "never";
  /** lo que ocupa el dibujo en el teléfono; sin él, el paso ya es el dibujo */
  band?: string;
  /** y en uno muy bajo */
  bandLow?: string;
  action: { label: string; count?: number; quiet?: boolean; disabled?: boolean; loading?: boolean; onPress: () => void };
  children?: React.ReactNode;
};

/**
 * El marco de la llegada: a un lado lo que se rellena, al otro los discos.
 *
 * Volver, a la izquierda; arriba, por dónde se va; en el centro una sola cosa y
 * su botón, del mismo ancho; abajo, el logo. Colores planos. En el teléfono los
 * discos van arriba y el botón abajo, donde cae el pulgar. El dibujo es uno solo
 * y no se va nunca: por eso va fuera de lo que cambia con cada paso.
 */
export default function Frame({
  page,
  leaving,
  foot: base,
  stage,
  steps,
  onBack,
  gone = false,
}: {
  /** lo que se ve; mientras se va, sigue siendo el paso de antes */
  page: Page;
  leaving: boolean;
  /** el botón de abajo y el sitio del dibujo ya son los del paso nuevo: no parpadean entre uno y otro */
  foot: Pick<Page, "button" | "action" | "band" | "bandLow">;
  stage: (className: string) => React.ReactNode;
  /** el camino: cuántos pasos son y por cuál se va */
  steps?: { at: number; of: number };
  onBack?: () => void;
  /** ha terminado: se va todo menos el dibujo */
  gone?: boolean;
}) {
  const { button: place = "wide", action } = base;
  const keyboard = useKeyboardInset();
  const foot = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  // los avisos, por encima del botón y no encima de él
  useEffect(() => {
    const el = foot.current;
    if (!el) return;
    const root = document.documentElement;
    const measure = () => root.style.setProperty("--layer-bottom-inset", `${el.offsetHeight}px`);
    const ro = new ResizeObserver(measure);
    ro.observe(el, { box: "border-box" });
    return () => {
      ro.disconnect();
      root.style.removeProperty("--layer-bottom-inset");
    };
  }, []);

  // qué queda por encima y por debajo de lo que se ve
  const [edge, setEdge] = useState({ up: false, down: false });
  const look = () => {
    const el = scroller.current;
    if (!el) return;
    const up = el.scrollTop > 8;
    const down = el.scrollHeight - el.scrollTop - el.clientHeight > 24;
    setEdge((e) => (e.up === up && e.down === down ? e : { up, down }));
  };
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(look);
    ro.observe(el);
    for (const c of el.children) ro.observe(c);
    return () => ro.disconnect();
  }, [page.id]);
  return (
    <div data-scrolled={edge.up || undefined} data-more={edge.down || undefined} className="onboarding-frame relative flex h-full flex-col text-center lg:w-1/2">
      <header
        inert={gone}
        className={`absolute inset-x-0 top-0 z-20 px-3 transition-opacity duration-base sm:px-6 ${gone ? "opacity-0" : ""}`}
        style={{ paddingTop: "calc(var(--safe-top) + var(--head-top))" }}
      >
        <span aria-hidden className="veil" data-edge="top" />
        <div className="relative grid h-12 grid-cols-[44px_1fr_44px] items-center">
          <RoundIcon label="Atrás" onPress={onBack} d="M17 10 H3.5 M9 4.5 L3.5 10 L9 15.5" />
          {steps && <Rays at={steps.at} of={steps.of} />}
        </div>
      </header>

      <div
        ref={scroller}
        onScroll={look}
        className="scroll-y relative min-h-0 flex-1 overflow-x-hidden"
      >
        <span
          aria-hidden
          style={{ ...bandOf(base), background: PANEL }}
          className={`band-panel absolute inset-x-0 top-0 transition-[height,opacity] duration-slow ease-out lg:fixed lg:inset-y-0 lg:left-1/2 lg:right-0 lg:h-auto ${gone ? "opacity-0" : ""}`}
        />
        {stage("band absolute inset-x-0 top-[var(--head)] lg:fixed lg:inset-y-0 lg:left-1/2 lg:right-0 lg:h-auto")}
        <Step key={page.id} page={page} leaving={leaving} scroller={scroller} />
      </div>

      <div
        ref={foot}
        inert={gone}
        className={`absolute inset-x-0 bottom-0 z-20 flex flex-col items-center px-5 pt-3 transition-opacity duration-base ${gone ? "opacity-0" : ""}`}
        style={{ paddingBottom: keyboard ? keyboard + 12 : "calc(var(--safe-bottom) + var(--foot-bottom))" }}
      >
        <span aria-hidden className="veil" data-edge="bottom" />
        <div className={`relative w-full max-w-[20rem] ${place === "always" ? "hidden" : place === "wide" ? "md:hidden" : ""}`}>
          <Act action={action} />
        </div>
        {!keyboard && (
          <span className="relative mt-5 flex aspect-[984/249] h-[15px] overflow-hidden shrink-0 lg:mt-7 lg:h-5">{/* sin prisa: asoma desde abajo cuando la bienvenida ya se ha ido */}
            <AnimatePresence>{!!steps && <SmallMark />}</AnimatePresence></span>
        )}
      </div>
    </div>
  );
}

/** lo que ocupa el dibujo en el teléfono, para quien lo pinta y para quien le hace sitio */
export const bandOf = (p: Pick<Page, "band" | "bandLow">) =>
  ({
    "--band": p.band ?? "0px",
    "--band-low": p.bandLow ?? "0px",
    "--panel": p.band ? `calc(${p.band} + var(--head) + 20px)` : "0px",
    "--panel-low": p.bandLow ? `calc(${p.bandLow} + var(--head) + 20px)` : "0px",
    "--band-tab": p.band ? "36dvh" : "0px",
    "--panel-tab": p.band ? "calc(36dvh + var(--head) + 40px)" : "0px",
  }) as React.CSSProperties;

/** lo que tarda en irse un paso, antes de que entre el siguiente */
export const LEAVE = 170;

/** lo de cada paso: se va de golpe y entra por partes, de arriba abajo */
const GROUP: Variants = {
  in: { transition: { delayChildren: 0.08, staggerChildren: 0.055 } },
  out: { opacity: 0, transition: { duration: LEAVE / 1000, ease: "easeOut" } },
};
const PART: Variants = {
  before: { opacity: 0, y: 12 },
  in: { opacity: 1, y: 0, transition: { duration: 0.5, ease: OUT } },
};
const PART_STILL: Variants = { before: { opacity: 0 }, in: { opacity: 1, transition: { duration: 0.15 } } };

function Step({
  page,
  leaving,
  scroller,
}: {
  page: Page;
  leaving: boolean;
  scroller: React.RefObject<HTMLDivElement | null>;
}) {
  const still = useReducedMotion();
  const place = page.button ?? "wide";
  const part = still ? PART_STILL : PART;
  const heading = useRef<HTMLHeadingElement>(null);
  // cada paso empieza arriba, y quien lee con la voz oye su título
  useEffect(() => {
    scroller.current?.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [scroller]);
  const inline = place === "never" ? "hidden" : place === "always" ? "flex" : "hidden md:flex";
  return (
    <motion.div
      // la estantería escucha la rueda de toda la ventana: aquí es para bajar
      data-scrollable
      variants={GROUP}
      initial="before"
      animate={leaving ? "out" : "in"}
      inert={leaving}
      className={`relative mx-auto flex min-h-full w-full flex-col items-center px-5 pb-[calc(var(--layer-bottom-inset,0px)+16px)] sm:px-6 lg:pb-[var(--head)] lg:pt-[var(--head)] ${
        page.band ? "pt-[var(--head)]" : "pt-[calc(var(--head)+var(--drop))]"
      } ${
        // en las listas largas el título no se mueve aunque cambie lo de debajo
        place === "never" ? "lg:pb-[calc(var(--layer-bottom-inset,0px)+32px)] lg:!pt-[calc(var(--head)+clamp(0px,5vh,56px))]" : "lg:justify-center"
      } ${page.wide ? "max-w-3xl" : "max-w-md"}`}
    >
      <div aria-hidden className="band w-full shrink-0 lg:hidden" style={bandOf(page)} />
      {page.logo && (
        <motion.span
          aria-hidden
          variants={part} className="flex h-[92px] shrink-0 pt-12 md:h-[152px] md:pt-24 lg:h-16 lg:pt-0 [@media(max-height:700px)]:h-[72px] [@media(max-height:700px)]:pt-8">
          <span className="rackr-mark block h-full bg-paper" />
        </motion.span>
      )}
      <h2
        ref={heading}
        tabIndex={-1}
        className={`text-balance outline-none ${page.logo ? "text-body text-content-secondary" : "text-display font-medium text-paper"} ${
          page.logo ? "pt-5 lg:!pt-6" : page.band ? "pt-12 md:pt-24 [@media(max-height:700px)]:pt-9" : "pt-9 [@media(max-height:700px)]:pt-3 sm:pt-12"
        } lg:pt-0`}
      >
        <Words text={page.title} />
      </h2>
      {page.note && (
        <motion.p variants={part} className="mt-2 text-balance text-body text-content-muted">
          {page.note}
        </motion.p>
      )}
      {page.children && (
        <motion.div
          variants={part}
          className="flex w-full flex-col items-center pt-7 [@media(max-height:700px)]:pt-4"
        >
          {page.children}
        </motion.div>
      )}
      <motion.div variants={part} className={`${inline} w-full max-w-[20rem] flex-col items-center ${page.children && !page.airy ? "mt-3" : "mt-8"}`}>
        <Act action={page.action} />
      </motion.div>
    </motion.div>
  );
}

/** Un título que llega palabra a palabra. */
function Words({ text }: { text: string }) {
  const still = useReducedMotion();
  if (still) return text;
  return text.split(" ").map((w, i) => (
    <motion.span
      key={`${i}${w}`}
      className="inline-block whitespace-pre"
      variants={{
        before: { opacity: 0, y: 10, filter: "blur(6px)" },
        in: {
          opacity: 1,
          y: 0,
          filter: "blur(0px)",
          transition: { duration: 0.55, ease: OUT, delay: 0.06 + i * 0.045 },
        },
      }}
    >
      {i ? ` ${w}` : w}
    </motion.span>
  ));
}

/** El botón: cambia de palabra sin saltar, y cuenta lo que se va eligiendo. */
function Act({ action }: { action: Page["action"] }) {
  return (
    <Button
      className="!h-[52px] w-full"
      // apagado también se lee: se sabe qué hará cuando se pueda
      variant={action.quiet || (action.disabled && !action.loading) ? "quiet" : "primary"}
      disabled={action.disabled}
      loading={action.loading}
      onClick={action.onPress}
    >
      <span className="inline-flex items-center gap-2">
        <Roll value={action.label} />
        {!!action.count && (
          <span className="tabular-nums opacity-50">
            <Roll value={String(action.count)} />
          </span>
        )}
      </span>
    </Button>
  );
}

/** Un texto que cambia rodando: el que estaba sube y se va, el nuevo entra por debajo. */
export function Roll({ value }: { value: string }) {
  const still = useReducedMotion();
  return (
    <span className="relative inline-grid overflow-hidden">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={value}
          className="col-start-1 row-start-1"
          initial={{ y: still ? 0 : "90%", opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: still ? 0 : "-90%", opacity: 0 }}
          transition={{ duration: 0.24, ease: OUT }}
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function RoundIcon({ label, onPress, d }: { label: string; onPress?: () => void; d: string }) {
  if (!onPress) return <span aria-hidden />;
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={label}
      className="pressable flex h-11 w-11 items-center justify-center rounded-full text-content-secondary transition-colors hover:bg-fill-subtle hover:text-paper"
    >
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
        <path d={d} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

/** Por dónde se va: un rayo por paso, y se van encendiendo. */
/** El logo de abajo: sube desde detrás del borde, y por ahí se va. */
function SmallMark() {
  const still = useReducedMotion();
  const under = still ? { opacity: 0 } : { y: "110%" };
  return (
    <motion.span
      aria-hidden
      initial={under}
      animate={{ y: 0, opacity: 1, transition: { duration: 0.8, delay: 0.4, ease: OUT } }}
      exit={{ ...under, transition: { duration: 0.25, ease: [0.6, 0, 0.8, 0.4] } }}
      className="rackr-mark block h-full bg-paper"
    />
  );
}

function Rays({ at, of }: { at: number; of: number }) {
  const still = useReducedMotion();
  const n = Math.max(of, 5);
  return (
    <motion.span
      // espera a que el logo le deje el sitio
      initial={{ opacity: 0, scale: still ? 1 : 0.6, rotate: still ? 0 : -60 }}
      animate={{ opacity: 1, scale: 1, rotate: 0, transition: { duration: 0.6, delay: 0.35, ease: OUT } }}
      role={at ? "img" : undefined}
      aria-label={at ? `Paso ${at} de ${of}` : undefined}
      aria-hidden={!at || undefined}
      className="justify-self-center"
    >
      <svg width="30" height="30" viewBox="-15 -15 30 30" fill="none" strokeWidth="2.6" strokeLinecap="round">
        {Array.from({ length: n }, (_, i) => (
          <path
            key={i}
            d="M0 -6.5 V-12.5"
            transform={`rotate(${(360 / n) * i})`}
            className={`transition-[stroke] duration-slow ease-out ${i < at ? "stroke-paper" : "stroke-paper/20"}`}
          />
        ))}
      </svg>
    </motion.span>
  );
}
