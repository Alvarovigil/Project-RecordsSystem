"use client";

import { haptic } from "@/lib/platform";
import { GLASS } from "./Entry";
import { TASTES } from "@/lib/starter/tastes";

/** Qué escuchas: se encienden los que se tocan, y cada uno pone su disco en el dibujo. */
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
              onClick={() => {
                haptic("tick");
                onChange(on ? chosen.filter((k) => k !== t.key) : [...chosen, t.key]);
              }}
              className={`pressable flex h-10 items-center rounded-full px-4 text-sub font-medium transition-[background-color,color,box-shadow] duration-base ease-out ${
                on ? "bg-paper text-ink" : `text-content-secondary hover:bg-paper/[0.12] hover:text-paper ${GLASS}`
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
