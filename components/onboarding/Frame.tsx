"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import Button from "@/components/ui/Button";
import { useKeyboardInset } from "@/hooks/useKeyboardInset";

/**
 * El marco de cada paso de la llegada: todo sobre un mismo eje.
 *
 * Arriba los pasos, que se tocan para saltar; el título siempre a la misma
 * altura; una sola cosa en el centro de lo que queda, y un botón. Sin nada
 * elegido el botón dice «Saltar»: ningún paso es obligatorio y ninguno
 * necesita un segundo botón para decirlo.
 */
export default function Frame({
  id,
  forward,
  steps,
  onBack,
  onLater,
  title,
  note,
  wide = false,
  action,
  children,
}: {
  /** qué paso es: al cambiar, entra desde su lado */
  id: string;
  forward: boolean;
  /** el camino: por dónde se va y a qué pasos se puede saltar */
  steps?: { label: string; current: boolean; go?: () => void }[];
  onBack?: () => void;
  onLater?: () => void;
  title: React.ReactNode;
  note?: React.ReactNode;
  /** los pasos de portadas piden más sitio en una pantalla grande */
  wide?: boolean;
  action: { label: string; quiet?: boolean; disabled?: boolean; loading?: boolean; onPress: () => void };
  children: React.ReactNode;
}) {
  const keyboard = useKeyboardInset();
  const heading = useRef<HTMLHeadingElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  // cada paso empieza arriba, y quien lee con la voz oye su título
  useEffect(() => {
    scroller.current?.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [id]);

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
    <div className="flex h-full flex-col text-center">
      <header className="shrink-0 px-3 sm:px-6" style={{ paddingTop: "calc(var(--safe-top) + 6px)" }}>
        <div className="grid h-12 grid-cols-[44px_1fr_44px] items-center">
          <RoundIcon label="Atrás" onPress={onBack} d="M12.5 4 L6.5 10 L12.5 16" />
          {steps && (
            <nav aria-label="Pasos" className="flex justify-center">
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
                    className={`block h-1.5 rounded-full transition-[width,background-color] duration-base ease-out ${
                      s.current
                        ? "w-5 bg-paper"
                        : s.go
                          ? "w-1.5 bg-content-muted group-hover:bg-paper"
                          : "w-1.5 bg-fill-strong"
                    }`}
                  />
                </button>
              ))}
            </nav>
          )}
          <span className="col-start-3">
            <RoundIcon label="Seguir en otro momento" onPress={onLater} d="M5 5 L15 15 M15 5 L5 15" />
          </span>
        </div>
      </header>

      <div ref={scroller} className="scroll-y min-h-0 flex-1 overflow-x-hidden">
        <motion.div
          key={id}
          initial={{ opacity: 0, x: forward ? 28 : -28 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className={`mx-auto flex min-h-full w-full flex-col items-center px-5 pb-6 pt-6 [@media(max-height:700px)]:pb-2 [@media(max-height:700px)]:pt-3 sm:px-6 sm:pt-10 ${
            wide ? "max-w-3xl" : "max-w-md"
          }`}
        >
          <h2 ref={heading} tabIndex={-1} className="text-balance text-display font-medium text-paper outline-none">
            {title}
          </h2>
          {note && <p className="mt-2 text-balance text-body text-content-muted">{note}</p>}
          <div className="flex w-full flex-1 flex-col items-center justify-center py-8 [@media(max-height:700px)]:py-3">{children}</div>
        </motion.div>
      </div>

      <div
        ref={foot}
        className="relative shrink-0 px-5 pt-3 before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-10 before:bg-gradient-to-t before:from-surface before:to-transparent"
        style={{ paddingBottom: keyboard ? keyboard + 12 : "calc(var(--safe-bottom) + 16px)" }}
      >
        <div className="flex justify-center">
          <Button
            className="min-w-52"
            size="lg"
            variant={action.quiet ? "ghost" : "primary"}
            disabled={action.disabled}
            loading={action.loading}
            onClick={action.onPress}
          >
            {action.label}
          </Button>
        </div>
      </div>
    </div>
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
