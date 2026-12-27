"use client";

import { haptic } from "@/lib/platform";
import { faceOf, TASTES } from "@/lib/starter/tastes";
import Fan, { BLANKS } from "./Fan";

/** Qué escuchas: palabras que se encienden, y arriba un disco por cada una. */
export default function TasteStep({ chosen, onChange }: { chosen: string[]; onChange: (keys: string[]) => void }) {
  // las últimas cinco: con más, el abanico deja de caber
  const faces = TASTES.filter((t) => chosen.includes(t.key))
    .sort((a, b) => chosen.indexOf(a.key) - chosen.indexOf(b.key))
    .slice(-5)
    .map((t) => ({ key: t.key as string, src: faceOf(t.key) }));
  return (
    <>
      <Fan items={faces.length ? faces : BLANKS} size="min(30vw, 15dvh, 140px)" />
      <ul className="mt-10 flex max-w-xl flex-wrap justify-center gap-x-5 sm:gap-x-7">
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
                className={`pressable h-11 text-title font-medium transition-colors duration-fast ${
                  on ? "text-paper" : "text-content-faint hover:text-content-secondary"
                }`}
              >
                {t.label}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
