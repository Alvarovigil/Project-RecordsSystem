/**
 * El título de un grupo dentro de un panel: la palabra, cuántos hay pegado a
 * ella y, al borde derecho, lo que se le puede hacer (ordenar, filtrar).
 */
export default function PanelHead({
  title,
  count,
  className = "",
  children,
}: {
  title: string;
  count?: number;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={`flex h-9 items-center gap-3 ${className}`}>
      <h3 className="flex min-w-0 flex-1 items-baseline gap-1.5 text-sub text-paper">
        {title}
        {count !== undefined && <span className="text-caption tabular-nums text-content-muted">{count}</span>}
      </h3>
      {children}
    </div>
  );
}
