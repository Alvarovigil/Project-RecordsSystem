import { type ReactNode } from "react";

/**
 * La cabecera de cada capítulo: número y nombre a un lado, y al otro una frase
 * que lo explica. Es lo que dice siempre dónde estás.
 */
export function ChapterName({ id, n, name }: { id?: string; n: string; name: string }) {
  return (
    <h2 id={id} className="flex items-baseline gap-3 text-body">
      <span className="mono text-sub text-[var(--chapter-muted)]">{n}</span>
      {name}
    </h2>
  );
}

export default function Chapter({ id, n, name, children }: { id?: string; n: string; name: string; children?: ReactNode }) {
  return (
    <div className="grid gap-x-6 gap-y-2 border-t border-[var(--chapter-line)] pt-4 md:grid-cols-2">
      <ChapterName id={id} n={n} name={name} />
      {children && <p className="max-w-[26rem] text-body text-[var(--chapter-muted)]">{children}</p>}
    </div>
  );
}

/** lo de muestra, dicho siempre igual */
export function Example({ className = "" }: { className?: string }) {
  return <span className={`mono text-label uppercase tracking-[0.04em] text-[var(--chapter-muted)] ${className}`}>Ejemplo</span>;
}
