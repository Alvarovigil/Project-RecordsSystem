"use client";

import { useRef, useState } from "react";
import { useDevice } from "@/hooks/useDevice";
import { PANEL_PILL } from "./PanelHead";
import Popover, { MENU_ROW } from "./Popover";
import Sheet, { SheetRow, Tick } from "./Sheet";

export type Option<T extends string> = {
  value: T;
  label: string;
  /** un dato de la fila: cuántos hay */
  hint?: string;
  /** qué quiere decir elegirla, debajo de su nombre (solo con ratón) */
  note?: string;
  /** en qué sentido va («A–Z») */
  way?: string;
  /** el sentido contrario: se llega volviendo a pulsar la fila elegida */
  turned?: { value: T; way: string };
};

/**
 * Elegir una cosa de una lista corta, con la forma de los demás menús.
 *
 * Un botón que dice lo elegido y, al pulsarlo, el resto: un menú con ratón y
 * una hoja en el teléfono. Lo elegido lleva una marca fina a la derecha, así
 * que las palabras no se mueven de su columna. Donde hay dos sentidos, volver
 * a pulsar lo elegido le da la vuelta, sin cerrar: se ve cambiar.
 */
export default function Select<T extends string>({
  value,
  options,
  onChange,
  label,
  align = "right",
  look = "plain",
  tall = false,
}: {
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
  /** para qué sirve, para quien no ve la palabra de al lado */
  label: string;
  align?: "left" | "right";
  /** `pill`: un ajuste con su propia fila; `plain`: al lado de un título */
  look?: "plain" | "pill";
  /** la pastilla con la altura de un `Segmented` `xs`, para ir en su misma fila */
  tall?: boolean;
}) {
  const { isPhone } = useDevice();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  const chosen = (o: Option<T>) => o.value === value || o.turned?.value === value;
  const way = (o: Option<T>) => (o.turned?.value === value ? o.turned.way : o.way);
  const current = options.find(chosen);

  const pick = (o: Option<T>) => {
    if (chosen(o) && o.turned) return onChange(o.value === value ? o.turned.value : o.value);
    if (!chosen(o)) onChange(o.value);
    setOpen(false);
    button.current?.focus({ preventScroll: true });
  };

  const turn = (o: Option<T>) =>
    chosen(o) && o.turned ? (
      <span className="flex items-center gap-1">
        {way(o)}
        <svg
          width="10"
          height="10"
          viewBox="0 0 10 10"
          fill="none"
          aria-hidden
          className={`transition-transform duration-fast motion-reduce:transition-none ${o.turned.value === value ? "rotate-180" : ""}`}
        >
          <path d="M5 1.8v6.4M2.4 5.8 5 8.4l2.6-2.6" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    ) : (
      o.hint
    );

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-haspopup={isPhone ? "dialog" : "listbox"}
        aria-expanded={open}
        aria-label={`${label}: ${[current?.label, current && way(current)].filter(Boolean).join(" ")}`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (open || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
          e.preventDefault();
          setOpen(true);
        }}
        className={
          look === "pill"
            ? `${PANEL_PILL} ${tall ? "!h-[34px] !pl-3.5 !pr-3" : "!pr-2.5"}`
            : `hit flex min-w-0 items-center gap-1.5 rounded-[4px] text-caption transition-colors duration-fast hover:text-paper ${
                open ? "text-paper" : "text-content-secondary"
              }`
        }
      >
        <span className="max-w-[12rem] truncate">
          {current?.label}
          {current && way(current) && ` ${way(current)}`}
        </span>
        <svg
          width="8"
          height="8"
          viewBox="0 0 8 8"
          fill="none"
          aria-hidden
          className={`shrink-0 opacity-60 transition-transform duration-fast motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
        >
          <path d="M1.2 2.7 4 5.4l2.8-2.7" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {isPhone ? (
        <Sheet open={open} onClose={() => setOpen(false)} title={label} size="auto">
          <div className="py-2">
            {options.map((o) => (
              <SheetRow key={o.value} label={o.label} detail={turn(o)} checked={chosen(o)} onClick={() => pick(o)} />
            ))}
          </div>
        </Sheet>
      ) : (
        <Popover
          open={open}
          onClose={() => setOpen(false)}
          anchor={button}
          label={label}
          role="listbox"
          place={align === "right" ? "end" : "start"}
          // el relleno del panel y el de la fila: lo de dentro cae en línea con el botón
          inset={16}
          className={options.some((o) => o.note) ? "w-[17rem]" : "min-w-[11.5rem] max-w-[17rem]"}
        >
          <div className="nest-p-1.5">
            {options.map((o) => {
              const on = chosen(o);
              return (
                <button
                  key={o.value}
                  type="button"
                  role="option"
                  aria-selected={on}
                  onClick={() => pick(o)}
                  onPointerMove={(e) => e.currentTarget.focus({ preventScroll: true })}
                  className={`${MENU_ROW} ${o.note ? "!h-auto py-2" : ""} focus:bg-fill focus:outline-none ${on ? "text-paper" : "text-content-secondary focus:text-paper"}`}
                >
                  <span className="min-w-0 flex-1 truncate">
                    {o.label}
                    {o.note && (
                      <span className="mt-0.5 block whitespace-normal text-caption text-content-muted">{o.note}</span>
                    )}
                  </span>
                  {turn(o) && <span className="shrink-0 text-caption tabular-nums text-content-muted">{turn(o)}</span>}
                  <Tick on={on} />
                </button>
              );
            })}
          </div>
        </Popover>
      )}
    </>
  );
}
