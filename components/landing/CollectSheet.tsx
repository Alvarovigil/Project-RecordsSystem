"use client";

import { Screen } from "./Device";
import { ScreenRecord, ScreenScan, ScreenSort } from "./Screens";
import { LightSheet, SheetCard, SheetPill, SheetPills } from "./Sheet";

/**
 * R3 · Colecciona, the first light sheet (108's «Website templates.»).
 *
 * Three cards in a row from a laptop up; below that a row you swipe, the
 * next card showing. Each card is 108's: a plain light ground at 4:3 with a
 * product shot on it, and under it the name, the step and what it does.
 *
 * The shots are flat screens of the app — no phone around them, a small
 * radius and a soft shadow — rising from the card's bottom edge: the scan
 * with its tray, the record as two screens (the sleeve, and the songs under
 * it), the shelf in its grid of sleeves. Hover, a tap or the keyboard brings
 * the second state: the screen lifts a little and the app takes its next step.
 */
function Shot({
  children,
  on,
  className,
}: {
  children: React.ReactNode;
  on: boolean;
  className: string;
}) {
  return (
    <div
      className={`absolute overflow-hidden rounded-lg shadow-shot transition-transform duration-[600ms] ease-[var(--ease-smooth)] motion-reduce:transition-none ${
        on ? "-translate-y-[3%]" : ""
      } ${className}`}
    >
      <Screen>{children}</Screen>
    </div>
  );
}

const CARDS = [
  {
    title: "Escanear",
    detail: "Apunta al código de barras",
    hint: "01",
    shots: (on: boolean) => (
      <Shot on={on} className="left-1/2 top-[7%] w-[56%] -translate-x-1/2 lg:w-[58%]">
        <ScreenScan on={on} />
      </Shot>
    ),
  },
  {
    title: "La ficha",
    detail: "Canciones, año, sello y edición",
    hint: "02",
    tags: ["1977", "Warner Bros. Records", "BSK 3010"],
    shots: (on: boolean) => (
      <>
        <Shot on={false} className="left-[4%] top-[7%] w-[48%] lg:left-[7%] lg:w-[44%]">
          <ScreenRecord on={on} view="sleeve" />
        </Shot>
        <Shot on={on} className="right-[4%] top-[26%] z-10 w-[38%] lg:right-[6%]">
          <ScreenRecord on={on} view="songs" />
        </Shot>
      </>
    ),
  },
  {
    id: "ordena",
    title: "Ordena y busca",
    detail: "Por artista, por año o por título",
    hint: "03",
    shots: (on: boolean) => (
      <Shot on={on} className="left-1/2 top-[7%] w-[56%] -translate-x-1/2 lg:w-[58%]">
        <ScreenSort on={on} />
      </Shot>
    ),
  },
];

export default function CollectSheet() {
  return (
    <LightSheet
      id="colecciona"
      meta={["Tu colección", "Escanea · Ficha · Ordena", "3 pasos"]}
      title={["Escanea el código de barras con el móvil.", "Y aparece el disco, con sus canciones."]}
    >
      <div className="land-rail -mx-[var(--land-pad)] -my-1 flex snap-x snap-mandatory gap-4 overflow-x-auto px-[var(--land-pad)] py-1 lg:mx-0 lg:grid lg:grid-cols-3 lg:gap-6 lg:overflow-visible lg:px-0">
        {CARDS.map(({ shots, ...card }) => (
          <div key={card.title} className="w-[80vw] shrink-0 snap-start md:w-[44vw] lg:w-auto">
            <SheetCard
              {...card}
              label={`${card.title}: ver el paso siguiente`}
              mediaClassName="aspect-[4/3] bg-[var(--land-sheet-2)]"
              media={shots}
            />
          </div>
        ))}
      </div>
      <SheetPills>
        <SheetPill href="/explorar">Mirar sin cuenta</SheetPill>
      </SheetPills>
    </LightSheet>
  );
}
