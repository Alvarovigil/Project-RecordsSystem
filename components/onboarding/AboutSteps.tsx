"use client";

import RetryImg from "@/components/ui/RetryImg";
import { haptic } from "@/lib/platform";
import { BLANK } from "./Stage";

export type Candidate = { key: string; title: string; artist: string; cover: string | null };

/** Tus tres: los huecos en grande (en un ordenador, al lado), y debajo lo que tienes para llenarlos. */
export function FavouriteStep({
  records,
  chosen,
  onChange,
}: {
  records: Candidate[];
  chosen: string[];
  onChange: (keys: string[]) => void;
}) {
  const full = chosen.length >= 3;
  const toggle = (key: string) => {
    if (!chosen.includes(key) && full) return haptic("warning");
    haptic("tick");
    onChange(chosen.includes(key) ? chosen.filter((k) => k !== key) : [...chosen, key]);
  };
  // las que quepan sin que la última fila se quede con una sola
  const cols = [5, 4, 3].find((c) => records.length % c !== 1) ?? 5;
  return (
    <>
      <div className="grid w-full max-w-md grid-cols-3 gap-3 lg:hidden">
        {[0, 1, 2].map((i) => {
          const r = records.find((x) => x.key === chosen[i]);
          return r ? (
            <button
              key={r.key}
              type="button"
              onClick={() => toggle(r.key)}
              aria-label={`Quitar ${r.title}`}
              className="pressable animate-saved aspect-square"
            >
              <RetryImg
                src={r.cover}
                alt=""
                className="h-full w-full rounded-[3px] object-cover shadow-[0_18px_44px_rgba(0,0,0,0.5)]"
              />
            </button>
          ) : (
            <span key={i} className={`aspect-square ${BLANK}`} />
          );
        })}
      </div>
      <ul
        className="mt-10 flex w-full flex-wrap justify-center gap-2.5 lg:mt-0"
        style={{ maxWidth: cols * 90 - 10 }}
      >
        {records.map((r) => {
          const on = chosen.includes(r.key);
          return (
            <li key={r.key} style={{ width: `calc((100% - ${(cols - 1) * 10}px) / ${cols})` }}>
              <button
                type="button"
                onClick={() => toggle(r.key)}
                aria-pressed={on}
                aria-label={`${r.title}, ${r.artist}`}
                title={`${r.title} · ${r.artist}`}
                className={`pressable block aspect-square w-full transition-opacity duration-base ${on ? "opacity-20" : full ? "opacity-45" : ""}`}
              >
                <RetryImg src={r.cover} alt="" className="h-full w-full rounded-[3px] bg-fill-subtle object-cover" />
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
