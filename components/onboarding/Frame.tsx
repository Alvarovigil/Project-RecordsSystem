"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import Button from "@/components/ui/Button";
import { useKeyboardInset } from "@/hooks/useKeyboardInset";

/**
 * El marco de cada paso de la llegada: por dónde vas arriba, una sola cosa en
 * medio y un solo botón abajo, siempre en el mismo sitio.
 *
 * El botón es el paso y es la salida: con algo elegido dice «Continuar» y sin
 * nada dice «Ahora no». Así ningún paso es obligatorio y ninguno necesita un
 * segundo botón para decirlo.
 */
export default function Frame({
  id,
  forward,
  progress,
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
  /** de 0 a 1; sin él no hay barra */
  progress?: number;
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

  const width = wide ? "max-w-3xl" : "max-w-md";

  return (
    <div className="flex h-full flex-col">
      <header className="shrink-0 px-3 sm:px-6" style={{ paddingTop: "calc(var(--safe-top) + 6px)" }}>
        <div className="flex h-12 items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Atrás"
            className={`pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-paper transition-colors hover:bg-fill-subtle ${
              onBack ? "" : "invisible"
            }`}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
              <path d="M12.5 4 L6.5 10 L12.5 16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <div
            role="progressbar"
            aria-label="Cuánto llevas"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round((progress ?? 0) * 100)}
            className={`mx-auto h-1 w-full max-w-[200px] overflow-hidden rounded-full bg-fill-strong ${progress === undefined ? "invisible" : ""}`}
          >
            <div
              className="h-full w-full origin-left rounded-full bg-paper transition-transform duration-slow ease-out"
              style={{ transform: `scaleX(${progress ?? 0})` }}
            />
          </div>
          <button
            type="button"
            onClick={onLater}
            className={`pressable flex h-11 shrink-0 items-center rounded-full px-3 text-sub text-content-muted transition-colors hover:text-paper ${
              onLater ? "" : "invisible"
            }`}
          >
            Luego
          </button>
        </div>
      </header>

      <div ref={scroller} className="scroll-y min-h-0 flex-1">
        <motion.div
          key={id}
          initial={{ opacity: 0, x: forward ? 28 : -28 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className={`mx-auto flex min-h-full w-full flex-col px-5 pb-8 pt-5 sm:px-6 sm:pt-10 ${width}`}
        >
          <h2 ref={heading} tabIndex={-1} className="text-balance text-display font-medium text-paper outline-none">
            {title}
          </h2>
          {note && <p className="mt-2.5 text-pretty text-body text-content-muted">{note}</p>}
          <div className="mt-7 flex-1">{children}</div>
        </motion.div>
      </div>

      <div
        ref={foot}
        className="relative shrink-0 px-5 pt-3 before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-10 before:bg-gradient-to-t before:from-surface before:to-transparent"
        style={{ paddingBottom: keyboard ? keyboard + 12 : "calc(var(--safe-bottom) + 16px)" }}
      >
        <div className="mx-auto max-w-[400px]">
          <Button
            block
            size="lg"
            variant={action.quiet ? "quiet" : "primary"}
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
