"use client";

import type { ReactNode } from "react";

/**
 * El interruptor entre las dos maneras de ver unos discos: la estantería en 3D
 * y la cuadrícula. Uno por aparato, porque son dos pantallas distintas:
 * `ViewSwitch` en el escritorio y `ViewButton` en el teléfono.
 */
export type ShelfViewMode = "shelf" | "grid";

export function ViewSwitch({
  view,
  onChange,
  children,
}: {
  view: ShelfViewMode;
  onChange: (view: ShelfViewMode) => void;
  /** lo que va pegado al interruptor, en la misma caja */
  children?: ReactNode;
}) {
  return (
    <div className="flex items-center border border-paper/20">
      {(["shelf", "grid"] as const).map((v) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          aria-label={v === "shelf" ? "Vista estantería" : "Vista cuadrícula"}
          aria-pressed={view === v}
          className={`hit-y flex h-[26px] w-[30px] items-center justify-center transition ${
            view === v
              ? "bg-paper/90 text-ink"
              : "text-paper/50 hover:text-paper"
          }`}
        >
          {v === "shelf" ? (
            /**
             * Three sleeves stood on edge — the rack, seen from where
             * you stand at it. The phone gets a different mark for the
             * same view because it IS a different view: there the
             * records lie in a pile you look down on, and drawing them
             * upright would describe a screen that does not exist on
             * that device.
             */
            <svg width="12" height="12" viewBox="0 0 83 83" fill="none">
              <rect width="22.33" height="83" fill="currentColor" />
              <rect x="30.33" width="22.33" height="83" fill="currentColor" />
              <rect x="60.67" width="22.33" height="83" fill="currentColor" />
            </svg>
          ) : (
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path
                d="M1 1h4v4H1zM7 1h4v4H7zM1 7h4v4H1zM7 7h4v4H7z"
                fill="currentColor"
              />
            </svg>
          )}
        </button>
      ))}
      {children}
    </div>
  );
}

/** la palabra del botón: adónde lleva, no dónde se está */
export const viewWord = (view: ShelfViewMode) => (view === "shelf" ? "Cuadrícula" : "Estantería");

export function ViewButton({
  view,
  onChange,
  caption = true,
  disabled,
}: {
  view: ShelfViewMode;
  onChange: (view: ShelfViewMode) => void;
  /** con la palabra debajo del dibujo */
  caption?: boolean;
  disabled?: boolean;
}) {
  return (
    <RoundButton
      label={view === "shelf" ? "Ver en cuadrícula" : "Ver la estantería"}
      caption={caption ? viewWord(view) : undefined}
      onClick={() => onChange(view === "shelf" ? "grid" : "shelf")}
      disabled={disabled}
    >
      {view === "shelf" ? <GridIcon /> : <ShelfIcon />}
    </RoundButton>
  );
}

export function RoundButton({
  label,
  caption,
  onClick,
  children,
  disabled = false,
  coach,
}: {
  /** lo señala un globo (ver Coachmark) */
  coach?: string;
  label: string;
  /** la palabra visible bajo el círculo; fuera del flujo, no le quita sitio al nombre del rack */
  caption?: string;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      data-coach={coach}
      disabled={disabled}
      /**
       * Darker glass, and taller.
       *
       * At 55% over a bright sleeve these read as light grey pucks: the tint
       * was doing the blurring's job and neither was doing enough. 72% with a
       * heavier blur puts the icon on something solid enough to be read
       * against any cover that passes behind it — and 48px is the size a
       * thumb aims at without looking, where 44 is the floor you are allowed
       * to hit.
       */
      /* Con palabra, la misma cápsula de cristal crece hacia abajo y a lo
         ancho lo justo: el dibujo arriba, la palabra debajo, todo un botón. */
      /* Con un filo: sobre el negro del lateral (cuando no hay funda detrás)
         el cristal oscuro se fundía con el fondo y la lupa parecía cortada
         por el borde de la pantalla. */
      className={`pressable relative flex shrink-0 items-center justify-center rounded-full bg-ink/72 text-paper/90 ring-1 ring-inset ring-paper/[0.08] backdrop-blur-xl disabled:opacity-40 ${
        caption ? "min-h-tap-lg min-w-tap-lg flex-col gap-1.5 px-2 py-2.5" : "h-tap-lg w-tap-lg"
      }`}
    >
      {children}
      {caption && (
        <span aria-hidden className="whitespace-nowrap text-chrome font-medium">
          {caption}
        </span>
      )}
    </button>
  );
}

/**
 * The two views, as the two shapes.
 *
 * The same pair the desktop bar uses, deliberately: a record for the shelf and
 * a block of four for the grid. Two words in a pill are two things to read
 * every time you look at the screen, and these two are the rare case where the
 * picture is not a decoration of the idea — it IS the idea. The words are
 * still there for anyone listening to the page.
 */
function ShelfIcon() {
  return (
    /**
     * Three slabs in perspective: the shelf seen from the front, with the
     * records behind receding. The old one was a record — a circle with a hole
     * — which named the contents rather than the view, and sat next to a grid
     * of squares that named a layout. Both marks describe an arrangement now,
     * which is what the switch is choosing between.
     */
    <svg width="15" height="15" viewBox="0 0 83 83" fill="none" aria-hidden>
      <rect x="10" width="63" height="10" fill="currentColor" />
      <rect x="5" y="18" width="73" height="10" fill="currentColor" />
      <rect y="36" width="83" height="47" fill="currentColor" />
    </svg>
  );
}

function GridIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 14 14" fill="none" aria-hidden>
      <path
        d="M1.6 1.6h4.2v4.2H1.6zM8.2 1.6h4.2v4.2H8.2zM1.6 8.2h4.2v4.2H1.6zM8.2 8.2h4.2v4.2H8.2z"
        fill="currentColor"
      />
    </svg>
  );
}
