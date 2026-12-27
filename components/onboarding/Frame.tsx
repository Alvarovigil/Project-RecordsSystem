"use client";

import { useEffect, useRef } from "react";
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
  onLater,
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
  onLater?: () => void;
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

  return (
    <div className="flex h-full flex-col text-center lg:w-1/2">
      <header className="relative z-10 shrink-0 px-3 sm:px-6" style={{ paddingTop: "calc(var(--safe-top) + 6px)" }}>
        <div className="grid h-12 grid-cols-[44px_1fr_44px] items-center">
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
                    className={`relative block h-1.5 rounded-full transition-[width,background-color] duration-slow ease-out ${
                      s.current ? "w-5" : "w-1.5"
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
          <span className="col-start-3">
            <RoundIcon label="Seguir en otro momento" onPress={onLater} d="M5 5 L15 15 M15 5 L5 15" />
          </span>
        </div>
      </header>

      <div ref={scroller} className="scroll-y relative min-h-0 flex-1 overflow-x-hidden">
        {stage("band absolute inset-x-0 top-0 lg:fixed lg:inset-y-0 lg:left-1/2 lg:right-0 lg:h-auto lg:bg-surface-raised")}
        <Step key={page.id} page={page} leaving={leaving} scroller={scroller} />
      </div>

      <div
        ref={foot}
        className={`relative z-10 shrink-0 px-5 pt-3 before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-10 before:bg-gradient-to-t before:from-surface before:to-transparent ${
          place === "always" ? "hidden" : place === "wide" ? "lg:hidden" : ""
        }`}
        style={{ paddingBottom: keyboard ? keyboard + 12 : "calc(var(--safe-bottom) + 16px)" }}
      >
        <div className="flex justify-center">
          <Act action={action} />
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
      className={`relative mx-auto flex min-h-full w-full flex-col items-center px-5 sm:px-6 lg:justify-center lg:pb-16 ${
        place === "always" ? "justify-center pb-[calc(var(--safe-bottom)+24px)]" : "pb-6 [@media(max-height:700px)]:pb-2"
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
        <motion.p variants={part} className="mt-2 text-balance text-body text-content-muted">
          {page.note}
        </motion.p>
      )}
      {page.children && (
        <motion.div
          variants={part}
          className={`flex w-full flex-col items-center justify-center py-8 [@media(max-height:700px)]:py-3 lg:flex-none lg:py-9 ${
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
function Act({ action }: { action: Page["action"] }) {
  return (
    <Button
      className="min-w-56"
      size="lg"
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
