"use client";

import { haptic } from "@/lib/platform";
import { TASTES } from "@/lib/starter/tastes";

/** Qué escuchas: se encienden los que se tocan, y cada uno pone su disco en el dibujo. */
export default function TasteStep({ chosen, onChange }: { chosen: string[]; onChange: (keys: string[]) => void }) {
  return (
    <ul className="flex max-w-xl flex-wrap justify-center gap-x-1.5 gap-y-2 sm:gap-2">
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
              className={`pressable group flex h-11 items-center gap-1.5 rounded-full border pl-3.5 pr-2.5 text-sub font-medium sm:gap-2.5 sm:pl-4 sm:pr-3 sm:text-body transition-[background-color,border-color,color] duration-base ease-out ${
                on
                  ? "border-paper bg-paper text-ink"
                  : "border-line text-content-secondary hover:border-line-strong hover:bg-fill-subtle hover:text-paper"
              }`}
            >
              {t.label}
              <Mark on={on} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** El más que se convierte en visto: gira y se va mientras el visto se dibuja. */
function Mark({ on }: { on: boolean }) {
  const line = "transition-[stroke-dashoffset] duration-slow ease-out motion-reduce:transition-none";
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className="shrink-0"
    >
      <path
        d="M8 3.5V12.5M3.5 8H12.5"
        className={`origin-center transition-[opacity,transform] duration-base ease-out motion-reduce:transition-none ${
          on ? "rotate-90 scale-50 opacity-0" : "opacity-60"
        }`}
      />
      <path pathLength={1} strokeDasharray="1 2" strokeDashoffset={on ? 0 : 1.2} d="M3.5 8.5 6.7 11.5 12.5 5" className={line} />
    </svg>
  );
}
