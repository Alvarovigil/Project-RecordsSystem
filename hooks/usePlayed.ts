"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { forgetRecords, readHistory, sessionAt, stillIn, withPlayed, writeHistory, type Played, type Session } from "@/lib/sonando-history";

/** cada cuánto se apunta que se sigue aquí */
const STILL = 60_000;

/** El historial de «Sonando» de `who`, y la sesión que se ha abierto. Null: aún no se sabe quién es. */
export function usePlayed(who: string | null) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [start, setStart] = useState(0);
  const now = useRef({ who, start });

  const change = useCallback((how: (kept: Session[]) => Session[]) => {
    const { who } = now.current;
    if (who === null) return;
    // se vuelve a leer: puede haber otra pestaña apuntando
    const next = how(readHistory(who));
    writeHistory(who, next);
    setSessions(next);
  }, []);

  useEffect(() => {
    if (who === null) return;
    const kept = readHistory(who);
    now.current = { who, start: sessionAt(kept, Date.now()) };
    setStart(now.current.start);
    setSessions(kept);
    const still = () => change((all) => stillIn(all, now.current.start, Date.now()));
    const clock = setInterval(still, STILL);
    window.addEventListener("pagehide", still);
    return () => {
      still();
      clearInterval(clock);
      window.removeEventListener("pagehide", still);
    };
  }, [who, change]);

  const add = useCallback((song: Played) => change((all) => withPlayed(all, now.current.start, song)), [change]);
  const clear = useCallback(() => {
    const { who } = now.current;
    if (who !== null) forgetRecords(who);
    change(() => []);
  }, [change]);
  return { sessions, start, add, clear };
}
