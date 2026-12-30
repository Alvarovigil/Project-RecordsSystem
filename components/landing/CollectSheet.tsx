"use client";

import { Screen } from "./Device";
import { ScreenScan, ScreenSearch, TakenOut } from "./Screens";
import { LightSheet, SheetCard, SheetPill, SheetPills } from "./Sheet";

/**
 * R3 · Colecciona, the first light sheet: getting your records in, and what
 * you get for it.
 *
 * Three cards in a row from a laptop up; below that a row you swipe, the
 * next card showing. The scan with three sleeves in its tray, the record out
 * of its sleeve in the colour of that pressing (the app's own drawing, with
 * the app's own data), and the search. Hover, a tap or the keyboard brings
 * the second state: the app takes its next step.
 */
function Shot({ children, on }: { children: React.ReactNode; on: boolean }) {
  return (
    <div
      className={`absolute left-1/2 top-[7%] w-[56%] -translate-x-1/2 overflow-hidden rounded-lg shadow-shot transition-transform duration-[600ms] ease-[var(--ease-smooth)] motion-reduce:transition-none lg:w-[58%] ${
        on ? "-translate-y-[3%]" : ""
      }`}
    >
      <Screen>{children}</Screen>
    </div>
  );
}

const CARDS = [
  {
    title: "Uno detrás de otro",
    detail: "Escanea los códigos de barras y añádelos todos de una vez.",
    label: "Escanear: añadir los tres discos",
    hint: "01",
    shots: (on: boolean) => (
      <Shot on={on}>
        <ScreenScan on={on} />
      </Shot>
    ),
  },
  {
    title: "Saca el vinilo de la funda",
    detail: "Con sus canciones, su año y su sello. Y su color, si se conoce.",
    label: "El vinilo: sacarlo de la funda",
    hint: "02",
    shots: (on: boolean) => (
      <div
        className={`absolute left-[22%] top-1/2 w-[46%] -translate-y-1/2 transition-transform duration-[900ms] ease-[var(--ease-smooth)] motion-reduce:transition-none ${
          on ? "-translate-x-[28%]" : ""
        }`}
      >
        <TakenOut on={on} />
      </div>
    ),
  },
  {
    title: "O búscalo",
    detail: "Por título o por artista. Aparece y lo añades.",
    label: "Buscar: probar con un título",
    hint: "03",
    shots: (on: boolean) => (
      <Shot on={on}>
        <ScreenSearch on={on} />
      </Shot>
    ),
  },
];

export default function CollectSheet() {
  return (
    <LightSheet
      id="colecciona"
      meta={["Tu colección", "Escanea · Míralo · Búscalo", "3 pasos"]}
      title={["Pasa la estantería por la cámara.", "Y llévala siempre encima."]}
    >
      <div className="land-rail -mx-[var(--land-pad)] -my-1 flex snap-x snap-mandatory gap-4 overflow-x-auto px-[var(--land-pad)] py-1 lg:mx-0 lg:grid lg:grid-cols-3 lg:gap-6 lg:overflow-visible lg:px-0">
        {CARDS.map(({ shots, ...card }) => (
          <div key={card.title} className="w-[80vw] shrink-0 snap-start md:w-[44vw] lg:w-auto">
            <SheetCard {...card} mediaClassName="aspect-[4/3] bg-[var(--land-sheet-2)]" media={shots} />
          </div>
        ))}
      </div>
      <SheetPills>
        <SheetPill href="/explorar">Mirar sin cuenta</SheetPill>
      </SheetPills>
    </LightSheet>
  );
}
