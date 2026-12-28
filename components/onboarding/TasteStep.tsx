"use client";

import { haptic } from "@/lib/platform";
import { FIELD } from "./Entry";
import { fetchCover } from "./Stage";
import { recordsFor, TASTES } from "@/lib/starter/tastes";

/** Qué escuchas: se encienden los que se tocan, y cada uno trae sus discos al dibujo. */
export default function TasteStep({ chosen, onChange }: { chosen: string[]; onChange: (keys: string[]) => void }) {
  return (
    <ul className="flex max-w-lg flex-wrap justify-center gap-2">
      {TASTES.map((t) => {
        const on = chosen.includes(t.key);
        return (
          <li key={t.key}>
            <button
              type="button"
              aria-pressed={on}
              // al acercarse ya se van bajando los suyos
              onPointerEnter={() => {
                if (!on) for (const r of recordsFor([t.key]).slice(0, 7)) fetchCover(r.cover);
              }}
              onClick={() => {
                haptic("tick");
                onChange(on ? chosen.filter((k) => k !== t.key) : [...chosen, t.key]);
              }}
              className={`pressable flex h-10 items-center rounded-full px-4 text-sub font-medium transition-[background-color,color,box-shadow] duration-base ease-out ${
                on ? "bg-paper text-ink" : `text-content-secondary hover:text-paper hover:ring-paper/40 ${FIELD}`
              }`}
            >
              {t.label}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
