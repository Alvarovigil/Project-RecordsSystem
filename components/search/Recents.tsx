"use client";

import type { Recent } from "@/lib/recent-searches";

/** Las búsquedas recientes: tocar una la repite, el aspa la olvida. */
export default function Recents({
  recents,
  onPick,
  onForget,
  onClear,
  className = "",
}: {
  recents: Recent[];
  onPick: (r: Recent) => void;
  onForget: (r: Recent) => void;
  onClear: () => void;
  className?: string;
}) {
  if (recents.length === 0) return null;
  return (
    <section aria-label="Búsquedas recientes" className={className}>
      <div className="flex items-baseline justify-between gap-4 pb-3">
        <h2 className="label text-content-muted">Búsquedas recientes</h2>
        <button
          type="button"
          onClick={onClear}
          className="pressable hit label text-content-faint transition-colors hover:text-paper"
        >
          Borrar todas
        </button>
      </div>
      <ul className="flex flex-wrap gap-2">
        {recents.map((r) => (
          <li key={r.q} className="flex max-w-full items-center rounded-full bg-fill">
            <button
              type="button"
              onClick={() => onPick(r)}
              className="pressable min-w-0 truncate py-2 pl-3.5 pr-1.5 text-sub text-content-secondary hover:text-paper"
            >
              {r.q}
            </button>
            <button
              type="button"
              onClick={() => onForget(r)}
              aria-label={`Quitar ${r.q} del historial`}
              className="pressable hit flex h-8 w-7 shrink-0 items-center justify-center text-content-faint hover:text-paper"
            >
              <svg width="9" height="9" viewBox="0 0 14 14" fill="none" aria-hidden>
                <path d="M2 2 L12 12 M12 2 L2 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
