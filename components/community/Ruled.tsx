import type { ReactNode } from "react";

/**
 * Un apartado de una ficha: su nombre pequeño sobre un filete, y lo suyo debajo.
 *
 * Así se ordena un perfil entero, columnas y secciones: el orden lo dan las
 * líneas y el aire, no las cajas.
 */
export default function Ruled({
  title,
  action,
  className = "",
  children,
}: {
  title: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`min-w-0 ${className}`}>
      <div className="flex items-baseline justify-between gap-3 border-b border-line-strong pb-1.5">
        <h2 className="text-sub text-content-secondary">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Una fila «qué … cuánto». Con `share`, el propio filete hace de barra. */
export function RuledRow({ label, value, share }: { label: ReactNode; value: ReactNode; share?: number }) {
  return (
    <span className="relative flex min-h-tap items-center justify-between gap-3 border-b border-line text-sub sm:min-h-0 sm:py-2">
      <span className="truncate text-content-secondary">{label}</span>
      <span className="shrink-0 tabular-nums text-paper">{value}</span>
      {share !== undefined && (
        <span aria-hidden className="absolute -bottom-px left-0 h-px bg-paper" style={{ width: `${Math.max(share, 2)}%` }} />
      )}
    </span>
  );
}
