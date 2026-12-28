/**
 * Lo que se rellena en la llegada: una sola pieza de cristal con sus filas.
 *
 * Cada fila es una cosa y se toca entera: lo que se escribe, a la izquierda, y
 * cómo va, a la derecha.
 */
export const GLASS = "bg-paper/[0.07] ring-1 ring-inset ring-paper/[0.07] backdrop-blur-2xl";

export function Group({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`w-full max-w-[22rem] divide-y divide-paper/[0.07] overflow-hidden rounded-lg text-left ${GLASS} ${className}`}>
      {children}
    </div>
  );
}

export function Row({ children, end }: { children: React.ReactNode; end?: React.ReactNode }) {
  return (
    <label className="flex h-[52px] cursor-text items-center gap-3 px-4 transition-colors duration-base ease-out focus-within:bg-paper/[0.06] hover:bg-paper/[0.04]">
      <span className="flex min-w-0 flex-1 items-center text-body">{children}</span>
      {end}
    </label>
  );
}
/** lo de dentro, sin adornos propios: la fila ya enseña el foco */
export const ENTRY = "h-full min-w-0 flex-1 bg-transparent text-paper outline-none placeholder:text-content-faint";
