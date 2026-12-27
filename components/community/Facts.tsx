"use client";

import type { Part } from "@/lib/telling";

/** La frase grande con la que se presentan una persona y un artista. */
export const FACTS = "text-pretty text-title text-content-muted";

export const many = (n: number, one: string, more: string) =>
  `${n.toLocaleString("es-ES")} ${n === 1 ? one : more}`;

/** Una frase de lib/telling: sus datos en claro, y los que llevan a algún sitio, tocables. */
export function Told({ parts, go = {} }: { parts: Part[]; go?: Record<string, (() => void) | null | undefined> }) {
  return (
    <>
      {parts.map((p, i) =>
        typeof p === "string" ? (
          p
        ) : (
          <Fact key={i} wrap={p.text.length > 14} onClick={go[p.slot] ?? undefined}>
            {p.text}
          </Fact>
        ),
      )}
    </>
  );
}

/** Un dato dentro de la frase: en claro, y subrayado si lleva a algún sitio. */
export function Fact({
  children,
  onClick,
  wrap = false,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  /** un título puede ser más largo que la línea; una cifra no se parte */
  wrap?: boolean;
}) {
  const look = `text-paper ${wrap ? "" : "whitespace-nowrap"}`;
  if (!onClick) return <span className={look}>{children}</span>;
  // un <button> es un bloque: un título de dos líneas dejaría su coma sola en
  // la siguiente. Este se parte como el texto que es
  return (
    <span
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        onClick();
      }}
      className={`${look} cursor-pointer underline decoration-paper/20 decoration-1 underline-offset-[0.18em] transition-colors hover:decoration-paper`}
    >
      {children}
    </span>
  );
}
