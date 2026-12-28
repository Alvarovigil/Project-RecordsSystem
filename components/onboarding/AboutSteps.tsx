"use client";

import RetryImg from "@/components/ui/RetryImg";
import { Check } from "@/components/record/PickTile";
import { haptic } from "@/lib/platform";
import { Rows } from "./Finder";
import { BLANK } from "./Stage";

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
  const full = chosen.length >= 3;
  const picks = chosen.map((c) => c.key);
  const toggle = (key: string) => {
    const on = picks.includes(key);
    if (!on && full) return haptic("warning");
    haptic("tick");
    onChange({ picks: on ? picks.filter((k) => k !== key) : [...picks, key] });
  };
  return (
    <>
      <div className="mb-3 grid w-full max-w-[18rem] grid-cols-3 gap-3 lg:hidden">
        {[0, 1, 2].map((i) => {
          const r = chosen[i];
          return r ? (
            <button
              key={r.key}
              type="button"
              onClick={() => toggle(r.key)}
              aria-label={`Quitar ${r.title}`}
              className="pressable animate-saved aspect-square"
            >
              <RetryImg src={r.cover} alt="" className="h-full w-full rounded-[3px] object-cover" />
            </button>
          ) : (
            <span key={i} className={`aspect-square ${BLANK}`} />
          );
        })}
      </div>
      <div className="record-list w-full max-w-[26rem] text-left">
        <Rows items={records} keyOf={(r) => r.key}>
          {(r) => <Row record={r} on={picks.includes(r.key)} full={full} onToggle={() => toggle(r.key)} />}
        </Rows>
      </div>
    </>
  );
}

function Row({
  record: r,
  on,
  full,
  onToggle,
}: {
  record: Candidate;
  on: boolean;
  full: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      aria-label={`${r.title}, ${r.artist}`}
      className={`group flex h-16 w-full items-center gap-3 rounded-[6px] text-left transition-opacity duration-base ${full && !on ? "opacity-45" : ""}`}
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
        <span className="block truncate text-caption text-content-muted">{r.artist}</span>
      </span>
      <span
        aria-hidden
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors duration-fast ${
          on
            ? "bg-paper text-ink"
            : "text-content-secondary ring-1 ring-inset ring-paper/20 group-hover:text-paper group-hover:ring-paper/50"
        }`}
      >
        {on ? <Check size={14} /> : null}
      </span>
    </button>
  );
}
