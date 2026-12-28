"use client";

import Button from "./Button";
import EmptyFan, { type EmptyArt } from "./EmptyFan";

/**
 * The most important screen in the app, and the one that always gets built
 * last.
 *
 * Every empty state here answers three questions in order: what is this place,
 * why is it empty, and what do I press. The third is not optional — a dead end
 * is a screen that tells you it is empty and then leaves you there. That is the
 * single rule this component exists to enforce: you cannot render one without
 * an action, because the type won't let you.
 *
 * Dos tamaños. La pantalla entera está vacía: centrado y sin caja, con el
 * abanico encima si lo que falta son discos o gente. Un hueco dentro de otra
 * cosa (`compact`): la tarjeta de siempre, solo con texto. Los errores tampoco
 * llevan dibujo: no hay nada que ilustrar, hay algo que reintentar.
 */
type Way = { label: string; href?: string; onClick?: () => void };

export default function EmptyState({
  title,
  body,
  action,
  secondary,
  more,
  art,
  compact = false,
}: {
  title: string;
  body: string;
  /** required: there is always somewhere to go from here */
  action: Way;
  secondary?: Way;
  /** una tercera salida, solo donde de verdad hay tres (la colección vacía) */
  more?: Way;
  art?: EmptyArt;
  compact?: boolean;
}) {
  return (
    <div
      className={
        compact ? "rounded-lg bg-fill-subtle p-5" : "flex flex-col items-center px-4 py-10 text-center md:py-20"
      }
    >
      {art && !compact && <EmptyFan art={art} className="mb-5" />}
      <p className={compact ? "text-body font-medium text-paper" : "text-heading text-paper [text-wrap:balance]"}>{title}</p>
      <p className={`text-sub text-content-muted ${compact ? "mt-1 max-w-[52ch]" : "mt-1.5 max-w-[40ch] [text-wrap:balance]"}`}>
        {body}
      </p>
      <div className={`flex flex-wrap gap-1.5 ${compact ? "mt-4" : "mt-5 justify-center"}`}>
        <Button variant={compact ? "secondary" : "primary"} size="sm" href={action.href} onClick={action.onClick}>
          {action.label}
        </Button>
        {[secondary, more].map(
          (way) =>
            way && (
              <Button key={way.label} variant="ghost" size="sm" href={way.href} onClick={way.onClick}>
                {way.label}
              </Button>
            ),
        )}
      </div>
    </div>
  );
}

/**
 * The skeletons live in `components/ui/Skeleton` now, and are re-exported from
 * here because four screens already import them from this file. There was a
 * second implementation in this module with a pulse of its own — two
 * skeletons blinking differently depending on which screen you were on.
 */
export { default as Skeleton } from "./Skeleton";
