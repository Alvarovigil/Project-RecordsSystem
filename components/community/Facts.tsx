"use client";

/** La frase grande con la que se presentan una persona y un artista. */
export const FACTS = "text-pretty text-title text-content-muted";

export const many = (n: number, one: string, more: string) =>
  `${n.toLocaleString("es-ES")} ${n === 1 ? one : more}`;

/** Un dato dentro de la frase: en claro, y subrayado si lleva a algún sitio. */
export function Fact({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
  if (!onClick) return <span className="whitespace-nowrap text-paper">{children}</span>;
  return (
    <button
      type="button"
      onClick={onClick}
      className="whitespace-nowrap text-paper underline decoration-paper/20 decoration-1 underline-offset-[0.18em] transition-colors hover:decoration-paper"
    >
      {children}
    </button>
  );
}
