"use client";

import { useState } from "react";
import RetryImg from "@/components/ui/RetryImg";
import Button from "@/components/ui/Button";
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
      <ul className="mt-12 flex max-w-md lg:mt-0 flex-wrap justify-center gap-2.5">
        {records.map((r) => {
          const on = chosen.includes(r.key);
          return (
            <li key={r.key}>
              <button
                type="button"
                onClick={() => toggle(r.key)}
                aria-pressed={on}
                aria-label={`${r.title}, ${r.artist}`}
                title={`${r.title} · ${r.artist}`}
                className={`pressable block h-14 w-14 transition-opacity lg:h-[72px] lg:w-[72px] duration-base ${on ? "opacity-20" : full ? "opacity-45" : ""}`}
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

const MAX_LINE = 160;

/** Una línea sobre ti, escrita como se va a leer, y una idea para arrancar. */
export function LineStep({ value, onChange, ideas }: { value: string; onChange: (v: string) => void; ideas: string[] }) {
  const [at, setAt] = useState(0);
  const left = MAX_LINE - value.length;
  return (
    <>
      <textarea
        value={value}
        // de un tirón: en el perfil es una frase, no un párrafo
        onChange={(e) => onChange(e.target.value.replace(/\n/g, " "))}
        maxLength={MAX_LINE}
        rows={value.length > 90 ? 5 : 3}
        aria-label="Una línea sobre ti"
        placeholder="Qué coleccionas, qué buscas…"
        enterKeyHint="done"
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          e.currentTarget.blur();
        }}
        className="block w-full resize-none bg-transparent text-center !text-title font-medium text-paper outline-none [text-wrap:balance] placeholder:text-content-faint"
      />
      <Button
        className="mt-4"
        onClick={() => {
          haptic("tick");
          onChange(ideas[at % ideas.length]);
          setAt(at + 1);
        }}
      >
        {at ? "Otra idea" : "Dame una idea"}
      </Button>
      <span aria-hidden={left >= 60} className={`mt-4 text-caption tabular-nums text-content-muted ${left < 60 ? "" : "invisible"}`}>
        {left}
      </span>
    </>
  );
}
