"use client";

/**
 * Lo que se hace y lo demás, en la misma pastilla.
 *
 * Un botón con su palabra y, tras una línea fina cada uno, los iconos que lo
 * acompañan: compartir, los tres puntos, los ajustes. Dos botones sueltos al lado compiten; juntos se lee
 * cuál manda. El remate toma el color de la pastilla (`SPLIT_TAIL`).
 */
export const SPLIT_TAIL =
  "relative flex h-full w-11 shrink-0 items-center justify-center last:rounded-r-full last:pr-1 text-current transition-opacity duration-fast before:absolute before:inset-y-3 before:left-0 before:w-px before:bg-current before:opacity-20 hover:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-line-focus";

export default function SplitButton({
  variant,
  tail,
  children,
  ...rest
}: {
  variant: "primary" | "secondary";
  tail: React.ReactNode;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <div
      className={`flex h-11 items-stretch rounded-full transition-colors duration-fast ${
        variant === "primary" ? "bg-paper text-ink" : "border border-line-strong text-paper"
      }`}
    >
      <button
        type="button"
        className="min-w-0 flex-1 select-none whitespace-nowrap rounded-l-full pl-5 pr-3.5 text-body font-medium transition-opacity duration-fast hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-line-focus"
        {...rest}
      >
        {children}
      </button>
      {tail}
    </div>
  );
}
