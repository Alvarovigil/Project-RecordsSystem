"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useSocial } from "./useSocial";
import { idleImport, importState, runImport, subscribeImport } from "@/lib/import-runner";
import type { ImportStatus } from "@/lib/data/types";

/**
 * Cómo va la importación, y retomarla si se quedó a medias.
 *
 * Quien lo use (Ajustes, la hoja) pregunta una vez por la última: si seguía en
 * marcha, arranca otra vez.
 */
export function useImport() {
  const { repo, features } = useSocial();
  const run = useSyncExternalStore(subscribeImport, importState, idleImport);
  const [last, setLast] = useState<ImportStatus | null>(null);
  const available = features?.imports ?? false;

  useEffect(() => {
    if (!available) return;
    let alive = true;
    repo
      .lastImport()
      .then((s) => {
        if (!alive) return;
        setLast(s);
        if (s?.state === "running") void runImport(repo, s);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [repo, available]);

  return { repo, available, ...run, status: run.status ?? last };
}
