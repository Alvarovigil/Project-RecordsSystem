"use client";

import Button from "./Button";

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
 * Deliberately quiet. An illustration and an exclamation mark make an empty
 * shelf feel like a failure; a card that reads like an index card in an archive
 * makes it feel like the beginning of one.
 *
 * The surface is the one `Card` uses (radius 14 on fill-subtle, no outline):
 * the empty state is a card, not a third kind of box.
 */
export default function EmptyState({
  title,
  body,
  action,
  secondary,
  more,
  compact = false,
  plain = false,
}: {
  title: string;
  body: string;
  /** required: there is always somewhere to go from here */
  action: { label: string; href?: string; onClick?: () => void };
  secondary?: { label: string; href?: string; onClick?: () => void };
  /** una tercera salida, solo donde de verdad hay tres (la colección vacía) */
  more?: { label: string; onClick: () => void };
  compact?: boolean;
  /** la pantalla entera está vacía: centrado y sin tarjeta, con una acción que manda */
  plain?: boolean;
}) {
  return (
    <div
      className={
        plain
          ? "flex flex-col items-center px-6 text-center"
          : `rounded-lg bg-fill-subtle ${compact ? "px-5 py-6" : "px-6 py-9"}`
      }
    >
      <p className="text-heading text-paper">{title}</p>
      <p className="mt-2 max-w-[52ch] text-sub text-content-muted">{body}</p>
      <div className={`mt-5 flex flex-wrap ${plain ? "justify-center gap-1.5" : "gap-2.5"}`}>
        <Button variant={plain ? "primary" : "secondary"} size={plain ? "sm" : "md"} href={action.href} onClick={action.onClick}>
          {action.label}
        </Button>
        {secondary && (
          <Button variant="ghost" size={plain ? "sm" : "md"} href={secondary.href} onClick={secondary.onClick}>
            {secondary.label}
          </Button>
        )}
        {more && (
          <Button variant="ghost" size={plain ? "sm" : "md"} onClick={more.onClick}>
            {more.label}
          </Button>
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
