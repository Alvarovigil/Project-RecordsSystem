/**
 * Dónde empieza una sección, dentro de un panel o de un menú.
 *
 * Trae su propio corte: la raya de lado a lado va encima del título, así que
 * no puede haber una sin el otro ni dos secciones separadas de forma distinta.
 * El título es lo único del panel con este tamaño y este peso; las filas, por
 * debajo. A su lado, cuántos hay; al borde derecho, lo que se le hace a toda la
 * sección (ordenar, filtrar). Quien va antes deja `PANEL_END` de aire.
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
    <div className={`flex h-[52px] shrink-0 items-center gap-3 border-t border-line first:border-t-0 ${className}`}>
      <h3 className="panel-title flex min-w-0 flex-1 items-baseline gap-2 text-body font-medium text-paper">
        {title}
        {count !== undefined && (
          <span className="text-caption font-normal tabular-nums text-content-muted">{count}</span>
        )}
      </h3>
      {children}
    </div>
  );
}

/** el aire con el que acaba una sección, antes del corte de la siguiente */
export const PANEL_END = "pb-5";

/**
 * Un dato o un ajuste de un panel: la palabra a la izquierda, tenue, y a la
 * derecha lo que vale o el botón que lo cambia. Las rayas finas van entre filas.
 */
export function PanelFact({
  label,
  tall = false,
  children,
}: {
  label: string;
  /** con un botón a la derecha: se pulsa, y pide más alto */
  tall?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-4 border-t border-line-overlay text-sub first:border-t-0 ${tall ? "h-11" : "h-8"}`}
    >
      <dt className="shrink-0 text-content-muted">{label}</dt>
      <dd className={`flex min-w-0 items-center justify-end text-paper ${tall ? "" : "truncate"}`}>{children || "—"}</dd>
    </div>
  );
}

/** el botón de un ajuste: el mismo si abre un menú o una ventana */
export const PANEL_PILL =
  "pressable hit-y flex h-7 min-w-0 shrink-0 items-center gap-1.5 rounded-full bg-fill px-3 text-sub text-paper transition-colors duration-fast hover:bg-fill-strong aria-expanded:bg-fill-strong";
