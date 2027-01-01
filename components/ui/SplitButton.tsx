"use client";

import Link from "@/components/ui/LayerLink";

/**
 * Lo que se hace y lo demás, en la misma pastilla.
 *
 * Un botón con su palabra y, tras una línea fina cada uno, los iconos que lo
 * acompañan: compartir, los tres puntos, los ajustes. Dos botones sueltos al lado compiten; juntos se lee
 * cuál manda. El remate toma el color de la pastilla (`SPLIT_TAIL`).
 */
const TAIL =
  "relative flex h-full shrink-0 items-center justify-center last:rounded-r-full text-current transition-opacity duration-fast disabled:cursor-not-allowed disabled:!opacity-35 before:absolute before:left-0 before:w-px before:bg-current before:opacity-20 hover:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-line-focus";
export const SPLIT_TAIL = `${TAIL} w-11 last:pr-1 before:inset-y-3`;
/** el remate de `size="sm"`; el alto que le falta al dedo lo pone `hit-y` */
export const SPLIT_TAIL_SM = `${TAIL} hit-y w-8 last:pr-0.5 before:inset-y-2`;

export default function SplitButton({
  variant,
  size = "md",
  tail,
  href,
  children,
  ...rest
}: {
  /** lo principal es ir a otro sitio, y no hacer algo aquí */
  href?: string;
  variant: "primary" | "secondary";
  /** `sm`, dentro de una fila */
  size?: "md" | "sm";
  tail: React.ReactNode;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const main = `min-w-0 flex-1 select-none whitespace-nowrap rounded-l-full font-medium transition-opacity duration-fast disabled:cursor-not-allowed disabled:!opacity-35 hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-line-focus ${
    size === "sm" ? "pl-3.5 pr-2.5 hit-y text-caption" : "pl-5 pr-3.5 text-body"
  }`;
  return (
    <div
      className={`flex items-stretch rounded-full transition-colors duration-fast ${size === "sm" ? "h-8" : "h-11"} ${
        variant === "primary" ? "bg-paper text-ink has-[>button:first-child:disabled]:bg-paper/40" : "border border-line-strong text-paper"
      }`}
    >
      {href ? (
        <Link href={href} className={`flex items-center justify-center ${main}`}>
          {children}
        </Link>
      ) : (
        <button type="button" className={main} {...rest}>
          {children}
        </button>
      )}
      {tail}
    </div>
  );
}

/** compartir, como remate de la pastilla: el mismo en una persona y en un rack */
export function ShareTail({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className={SPLIT_TAIL}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
        <path
          d="M8 10.5V2.6 M5 5.4 L8 2.4 L11 5.4 M3.2 9.4v3.2a1 1 0 0 0 1 1h7.6a1 1 0 0 0 1-1V9.4"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
