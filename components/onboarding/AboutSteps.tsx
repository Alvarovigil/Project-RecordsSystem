"use client";

import { useState } from "react";
import PickSlots, { Swap } from "@/components/record/PickSlots";
import RetryImg from "@/components/ui/RetryImg";
import { Check } from "@/components/record/PickTile";
import { haptic } from "@/lib/platform";
import { Rows } from "./Finder";

export type Candidate = { key: string; title: string; artist: string; cover: string | null };

/**
 * Tus tres favoritos, de entre los discos que se tienen.
 *
 * Lo elegido se ve al lado, puesto ya en el perfil.
 */
export function FavouriteStep({
  records,
  chosen,
  onChange,
}: {
  records: Candidate[];
  chosen: Candidate[];
  onChange: (c: { picks: string[] }) => void;
}) {
  const [waiting, setWaiting] = useState<string | null>(null);
  const picks = chosen.map((c) => c.key);
  const change = (next: string[]) => {
    haptic("tick");
    setWaiting(null);
    onChange({ picks: next });
  };
  const swap = (out: string, into: string) => change(picks.map((k) => (k === out ? into : k)));
  const toggle = (key: string) => {
    const on = picks.includes(key);
    if (waiting && on) return swap(key, waiting);
    if (key === waiting) return setWaiting(null);
    if (!on && picks.length >= 3) {
      // un cuarto: se pregunta por cuál se cambia
      haptic("tick");
      return setWaiting(key);
    }
    change(on ? picks.filter((k) => k !== key) : [...picks, key]);
  };
  return (
    <>
      <div className="mb-3 w-full max-w-[18rem] lg:hidden">
        <PickSlots
          picks={chosen.map((c) => ({ ...c, id: c.key }))}
          replacing={Boolean(waiting)}
          onOrder={(ids) => onChange({ picks: ids })}
          onTake={toggle}
        />
      </div>
      <div className="record-list w-full max-w-[26rem] text-left">
        <Rows items={records} keyOf={(r) => r.key}>
          {(r) => <Row record={r} on={picks.includes(r.key)} waiting={waiting} onToggle={() => toggle(r.key)} />}
        </Rows>
      </div>
    </>
  );
}

function Row({
  record: r,
  on,
  waiting,
  onToggle,
}: {
  record: Candidate;
  on: boolean;
  /** el cuarto, mientras se dice por cuál se cambia */
  waiting: string | null;
  onToggle: () => void;
}) {
  const asking = waiting === r.key;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      aria-label={waiting && on ? `Cambiar ${r.title}, ${r.artist}` : `${r.title}, ${r.artist}`}
      className={`group flex h-16 w-full items-center gap-3 rounded-[6px] text-left transition-opacity duration-base ${waiting && !on && !asking ? "opacity-45" : ""}`}
    >
      <RetryImg
        src={r.cover}
        alt=""
        loading="lazy"
        draggable={false}
        className="h-12 w-12 shrink-0 rounded-[3px] bg-fill-subtle object-cover"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body text-paper">{r.title}</span>
        <span aria-live="polite" className={`block truncate text-caption ${asking ? "text-paper" : "text-content-muted"}`}>
          {asking ? "¿Por cuál lo cambias?" : r.artist}
        </span>
      </span>
      <span
        aria-hidden
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors duration-fast ${
          on
            ? "bg-paper text-ink"
            : "text-content-secondary ring-1 ring-inset ring-paper/20 group-hover:text-paper group-hover:ring-paper/50"
        }`}
      >
        {on ? waiting ? <Swap /> : <Check size={14} /> : null}
      </span>
    </button>
  );
}
