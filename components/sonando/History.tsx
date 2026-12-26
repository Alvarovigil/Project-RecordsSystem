"use client";

import { useState } from "react";
import ConfirmButton from "@/components/ui/ConfirmButton";
import RetryImg from "@/components/ui/RetryImg";
import { dataMode } from "@/lib/platform";
import { dayAndHour, hourOf, type Played, type Session } from "@/lib/sonando-history";

/** lo que se enseña de golpe: el resto, si se pide */
const FEW = 12;

/** El historial: la sesión de ahora y las de antes, de lo último a lo primero. */
export default function History({
  sessions,
  start,
  outside,
  coverOf,
  onPick,
  onClear,
}: {
  sessions: Session[];
  /** la que está abierta */
  start: number;
  /** se pregunta fuera por lo que no se reconoce aquí */
  outside: boolean;
  coverOf: (song: Played) => string | null;
  onPick: (song: Played) => void;
  onClear: () => void;
}) {
  const [now] = useState(() => Date.now());
  const [frugal] = useState(() => dataMode() !== "free");
  const [all, setAll] = useState(false);
  const shown = all ? sessions : sessions.slice(0, FEW);
  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-title font-medium text-paper">Historial</h2>
        {sessions.length > 0 && (
          <ConfirmButton
            label="Borrar el historial"
            confirmLabel="Borrar todo"
            onConfirm={onClear}
            className="hit"
            icon={
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
                <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5 5 13h6l.5-8.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            }
          />
        )}
      </div>
      {sessions.length === 0 && <p className="mt-3 text-body text-content-secondary">Aquí quedan las canciones que vayan sonando.</p>}
      {shown.map((s) => (
        <section key={s.start} className="mt-7">
          <h3 className="label text-content-muted">{s.start === start ? "Esta sesión" : dayAndHour(s.start, now)}</h3>
          <ul className="-mx-2 mt-2">
            {[...s.songs].reverse().map((song) => {
              const cover = coverOf(song);
              return (
                <li key={song.at}>
                  <button
                    type="button"
                    onClick={() => onPick(song)}
                    className="pressable flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-fill-subtle"
                  >
                    <span className="h-11 w-11 shrink-0 overflow-hidden rounded-[2px] bg-fill">
                      {cover && <RetryImg src={cover} alt="" loading="lazy" className="h-full w-full object-cover" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body text-paper">{song.title}</span>
                      <span className="block truncate text-sub text-content-secondary">{song.artist}</span>
                    </span>
                    <span className="shrink-0 text-sub tabular-nums text-content-muted">{hourOf(song.at)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {shown.length < sessions.length && (
        <button type="button" onClick={() => setAll(true)} className="pressable hit mt-5 text-sub text-content-secondary underline underline-offset-4 hover:text-paper">
          Ver las anteriores
        </button>
      )}
      <p className="mt-9 text-sub text-content-muted">
        Se guarda solo en este dispositivo.
        {frugal && " Para no gastar tus datos, va aprendiendo tus discos poco a poco."}
        {outside && " Para reconocer lo que no está en tus discos se envían unos segundos a un servicio externo. El sonido no se guarda en Rackr."}
      </p>
    </div>
  );
}
