"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "framer-motion";
import Button from "@/components/ui/Button";
import { useKeyboardInset } from "@/hooks/useKeyboardInset";

const OUT = [0.16, 1, 0.3, 1] as const;

export type Page = {
  /** qué paso es: al cambiar, se va el que estaba y entra este */
  id: string;
  title: string;
  note?: string;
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
  second?: { label: string; onPress: () => void };
  children?: React.ReactNode;
};

/**
 * El marco de la llegada: todo sobre un mismo eje.
 *
 * Arriba los pasos, que se tocan para saltar; una sola cosa en el centro, y un
 * botón. Sin nada elegido el botón dice «Saltar»: ningún paso es obligatorio y
 * ninguno necesita un segundo botón para decirlo. El dibujo es uno solo y no se
 * va nunca: por eso va fuera de lo que cambia con cada paso.
 */
export default function Frame({
  page,
  leaving,
  foot: { button: place = "wide", action },
  stage,
  steps,
  onBack,
  gone = false,
}: {
  /** lo que se ve; mientras se va, sigue siendo el paso de antes */
  page: Page;
  leaving: boolean;
  /** el botón de abajo ya es el del paso nuevo: no parpadea entre uno y otro */
  foot: Pick<Page, "button" | "action">;
  stage: (className: string) => React.ReactNode;
  /** el camino: por dónde se va y a qué pasos se puede saltar */
  steps?: { label: string; current: boolean; go?: () => void }[];
  onBack?: () => void;
  /** ha terminado: se va todo menos el dibujo */
  gone?: boolean;
}) {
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
        style={{ paddingTop: "calc(var(--safe-top) + 6px)" }}
      >
        <span aria-hidden className="veil" data-edge="top" />
        <div className="relative grid h-12 grid-cols-[44px_1fr_44px] items-center">
          {!steps && <span aria-hidden className="rackr-mark col-start-2 h-[18px] justify-self-center bg-paper" />}
          <RoundIcon label="Atrás" onPress={onBack} d="M12.5 4 L6.5 10 L12.5 16" />
          {steps && (
            <motion.nav
              aria-label="Pasos"
              className="flex justify-center"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4 }}
            >
              {steps.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={s.go}
                  disabled={!s.go}
                  aria-label={s.label}
                  aria-current={s.current ? "step" : undefined}
                  title={s.label}
                  className="group flex h-11 items-center px-[5px]"
                >
                  <span
                    className={`relative block h-1 rounded-full transition-[width,background-color] duration-slow ease-out ${
                      s.current ? "w-4" : "w-1"
                    } ${s.go ? "bg-content-muted group-hover:bg-paper" : "bg-fill-strong"}`}
                  >
                    {/* una sola marca que viaja: se ve cuánto se ha avanzado */}
                    {s.current && (
                      <motion.span
                        layoutId="onboarding-step"
                        transition={{ type: "spring", duration: 0.55, bounce: 0.18 }}
                        className="absolute inset-0 rounded-full bg-paper"
                        style={{ borderRadius: 999 }}
                      />
                    )}
                  </span>
                </button>
              ))}
            </motion.nav>
          )}
        </div>
      </header>

      <div
        ref={scroller}
        onScroll={look}
        className="scroll-y relative min-h-0 flex-1 overflow-x-hidden">
        {stage("band absolute inset-x-0 top-[calc(var(--head)+var(--drop))] lg:fixed lg:inset-y-0 lg:left-1/2 lg:right-0 lg:h-auto")}
        <Step key={page.id} page={page} leaving={leaving} scroller={scroller} />
      </div>

      <div
        ref={foot}
        inert={gone}
        className={`absolute inset-x-0 bottom-0 z-20 px-5 pt-3 transition-opacity duration-base ${gone ? "opacity-0" : ""} ${
          place === "always" ? "hidden" : place === "wide" ? "lg:hidden" : ""
        }`}
        style={{ paddingBottom: keyboard ? keyboard + 12 : "calc(var(--safe-bottom) + 16px)" }}
      >
        <span aria-hidden className="veil" data-edge="bottom" />
        <div className="relative flex justify-center">
          <Act action={action} wide />
        </div>
      </div>
    </div>
  );
}

/** lo que ocupa el dibujo en el teléfono, para quien lo pinta y para quien le hace sitio */
export const bandOf = (p: Pick<Page, "band" | "bandLow">) =>
  ({ "--band": p.band ?? "0px", "--band-low": p.bandLow ?? "0px" }) as React.CSSProperties;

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
  const inline = place === "never" ? "hidden" : place === "always" ? "flex" : "hidden lg:flex";
  return (
    <motion.div
      variants={GROUP}
      initial="before"
      animate={leaving ? "out" : "in"}
      inert={leaving}
      className={`relative mx-auto flex min-h-full w-full flex-col items-center px-5 sm:px-6 ${
        // en las listas largas el título no se mueve aunque cambie lo de debajo
        place === "never" ? "lg:pt-[calc(var(--head)+3vh)]" : "lg:justify-center"
      } lg:pb-[calc(var(--layer-bottom-inset,0px)+48px)] ${
        place === "always" ? "justify-center pb-[calc(var(--safe-bottom)+24px)] pt-[var(--head)]" : "pb-[calc(var(--layer-bottom-inset,0px)+16px)] pt-[calc(var(--head)+var(--drop))]"
      } ${page.wide ? "max-w-3xl" : "max-w-md"}`}
    >
      <div aria-hidden className="band w-full shrink-0 lg:hidden" style={bandOf(page)} />
      <h2
        ref={heading}
        tabIndex={-1}
        className={`text-balance text-display font-medium text-paper outline-none ${
          page.band ? "pt-7" : "pt-6 [@media(max-height:700px)]:pt-3 sm:pt-10"
        } lg:pt-6`}
      >
        <Words text={page.title} />
      </h2>
      {page.note && (
        <motion.p variants={part} className="mt-2.5 text-balance text-body text-content-secondary">
          {page.note}
        </motion.p>
      )}
      {page.children && (
        <motion.div
          variants={part}
          className={`flex w-full flex-col items-center py-8 [@media(max-height:700px)]:py-3 lg:flex-none lg:py-9 ${
            place === "always" ? "" : "flex-1"
          }`}
        >
          {page.children}
        </motion.div>
      )}
      <motion.div variants={part} className={`${inline} flex-col items-center gap-1 ${page.children ? "" : "mt-10"}`}>
        <Act action={page.action} />
        {page.second && (
          <Button variant="ghost" onClick={page.second.onPress}>
            {page.second.label}
          </Button>
        )}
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
function Act({ action, wide = false }: { action: Page["action"]; /** en el teléfono, de lado a lado: es donde cae el pulgar */ wide?: boolean }) {
  return (
    <Button
      className={`${wide ? "h-12 w-full max-w-[22rem] lg:h-11 lg:w-auto lg:min-w-40" : "min-w-40"} ${action.quiet ? "backdrop-blur-2xl" : ""}`}
      variant={action.quiet ? "quiet" : "primary"}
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
