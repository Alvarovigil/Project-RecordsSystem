"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  readRecents,
  withRecent,
  withoutRecent,
  writeRecents,
  type Recent,
  type RecentMode,
} from "@/lib/recent-searches";

/**
 * El historial del buscador.
 *
 * Una frase cuenta como búsqueda cuando ha encontrado algo y se ha quedado
 * quieta un momento, o cuando se cierra el buscador con ella puesta (que es lo
 * que pasa al abrir un resultado). Ni cada letra ni lo que no dio nada.
 */
export function useRecentSearches(open: boolean, mode: RecentMode, query: string, found: boolean) {
  const [all, setAll] = useState<Recent[]>([]);
  useEffect(() => {
    if (open) setAll(readRecents());
  }, [open]);

  const write = useCallback((next: Recent[]) => {
    writeRecents(next);
    setAll(next);
  }, []);

  const q = query.trim();
  const now = useRef<Recent | null>(null);
  now.current = found && q ? { q, mode } : null;

  useEffect(() => {
    if (!open || !found || !q) return;
    const t = setTimeout(() => write(withRecent(readRecents(), { q, mode })), 1500);
    return () => clearTimeout(t);
  }, [open, found, q, mode, write]);

  useEffect(() => {
    if (!open) return;
    return () => {
      if (now.current) writeRecents(withRecent(readRecents(), now.current));
    };
  }, [open]);

  return {
    recents: all.filter((r) => r.mode === mode).slice(0, 8),
    forget: (r: Recent) => write(withoutRecent(readRecents(), r)),
    clear: () => write(readRecents().filter((r) => r.mode !== mode)),
  };
}
