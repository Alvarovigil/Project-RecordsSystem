"use client";

import RetryImg from "@/components/ui/RetryImg";
import { Check } from "@/components/record/PickTile";
import { haptic } from "@/lib/platform";
import { faceOf, TASTES } from "@/lib/starter/tastes";

/** Qué escuchas: cada gusto es una portada, y se toca. */
export default function TasteStep({ chosen, onChange }: { chosen: string[]; onChange: (keys: string[]) => void }) {
  return (
    <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
      {TASTES.map((t, i) => {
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
              className={`pressable relative block aspect-[4/3] w-full overflow-hidden rounded-lg text-left ring-2 ring-offset-2 ring-offset-surface transition-shadow duration-fast sm:aspect-square ${
                on ? "ring-paper" : "ring-transparent"
              }`}
            >
              <RetryImg
                src={faceOf(t.key)}
                alt=""
                loading={i < 8 ? "eager" : "lazy"}
                draggable={false}
                className={`absolute inset-0 h-full w-full bg-fill-subtle object-cover transition-opacity duration-base ${on ? "" : "opacity-75"}`}
              />
              <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-ink via-ink/55 via-35% to-transparent" />
              <span className="absolute inset-x-0 bottom-0 p-3 text-body font-medium leading-tight text-paper">{t.label}</span>
              {on && (
                <span
                  aria-hidden
                  className="animate-saved absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-paper text-ink shadow-pill"
                >
                  <Check />
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
