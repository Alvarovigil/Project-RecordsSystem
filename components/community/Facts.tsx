"use client";

/** La frase grande con la que se presentan una persona y un artista. */
export const FACTS = "text-pretty text-title text-content-muted";

export const many = (n: number, one: string, more: string) =>
  `${n.toLocaleString("es-ES")} ${n === 1 ? one : more}`;

/** «Where Do We Go?» ya cierra la frase: detrás no va otro punto */
export const endsSentence = (title: string) => /[.!?…]$/.test(title);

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
