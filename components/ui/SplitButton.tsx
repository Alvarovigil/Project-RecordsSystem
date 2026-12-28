"use client";

/**
 * Lo que se hace y lo demás, en la misma pastilla.
 *
 * Un botón con su palabra y, tras una línea fina cada uno, los iconos que lo
 * acompañan: compartir, los tres puntos, los ajustes. Dos botones sueltos al lado compiten; juntos se lee
 * cuál manda. El remate toma el color de la pastilla (`SPLIT_TAIL`).
 */
const TAIL =
  "relative flex h-full shrink-0 items-center justify-center last:rounded-r-full text-current transition-opacity duration-fast before:absolute before:left-0 before:w-px before:bg-current before:opacity-20 hover:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-line-focus";
export const SPLIT_TAIL = `${TAIL} w-11 last:pr-1 before:inset-y-3`;
/** el remate de `size="sm"`; el alto que le falta al dedo lo pone `hit-y` */
export const SPLIT_TAIL_SM = `${TAIL} hit-y w-8 last:pr-0.5 before:inset-y-2`;

export default function SplitButton({
  variant,
  size = "md",
  tail,
  children,
  ...rest
}: {
  variant: "primary" | "secondary";
  /** `sm`, dentro de una fila */
  size?: "md" | "sm";
  tail: React.ReactNode;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <div
      className={`flex items-stretch rounded-full transition-colors duration-fast ${size === "sm" ? "h-8" : "h-11"} ${
        variant === "primary" ? "bg-paper text-ink" : "border border-line-strong text-paper"
      }`}
    >
      <button
        type="button"
        className={`min-w-0 flex-1 select-none whitespace-nowrap rounded-l-full font-medium transition-opacity duration-fast hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-line-focus ${
          size === "sm" ? "pl-3.5 pr-2.5 hit-y text-caption" : "pl-5 pr-3.5 text-body"
        }`}
        {...rest}
      >
        {children}
      </button>
      {tail}
    </div>
  );
}
