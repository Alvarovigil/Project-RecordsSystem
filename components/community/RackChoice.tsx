"use client";

import { useState } from "react";
import RackRow from "@/components/community/RackRow";
import type { Collection } from "@/lib/collections";
import { rackOfCollection } from "@/lib/rack";

/**
 * Un rack como sitio donde un disco está o no está.
 *
 * La misma {@link RackRow} de siempre con el control de la derecha diciendo el
 * estado: en verde y con su marca si el disco está dentro, vacío y con un más si
 * no. Con ratón, el de dentro enseña lo que hará al pulsarlo: quitarlo.
 *
 * La colección no se desmarca: es todo lo que tienes, y salir de ella es
 * eliminar el disco, que se hace aparte.
 */
export default function RackChoice({
  rack,
  held,
  note,
  coverOf,
  onAdd,
  onRemove,
}: {
  rack: Collection;
  held: boolean;
  note?: string;
  coverOf?: (vinylId: string) => string | null;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const locked = held && rack.kind === "collection";
  // recién añadido se ve la marca, no el «quitar», hasta que el ratón sale
  const [fresh, setFresh] = useState(false);
  const offer = held && !locked && !fresh;
  return (
    <div onPointerLeave={() => setFresh(false)}>
    <RackRow
      rack={rackOfCollection(rack, coverOf, { locked, note })}
      active={held}
      disabled={locked}
      className="group/rack"
      onClick={() => {
        if (locked) return;
        setFresh(!held);
        if (held) onRemove();
        else onAdd();
      }}
      trailing={
        <span
          className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors duration-150 ${
            held
              ? `bg-success/15 text-success ${offer ? "[@media(hover:hover)]:group-hover/rack:bg-paper [@media(hover:hover)]:group-hover/rack:text-ink" : ""}`
              : "border border-line-strong text-content-secondary [@media(hover:hover)]:group-hover/rack:border-paper [@media(hover:hover)]:group-hover/rack:text-paper"
          }`}
        >
          <span className="sr-only">{locked ? "Guardado" : held ? "Guardado. Quitar" : "Añadir"}</span>
          {held ? (
            <>
              <svg
                width="14"
                height="14"
                viewBox="0 0 14 14"
                fill="none"
                aria-hidden
                className={!offer ? "" : "[@media(hover:hover)]:group-hover/rack:hidden"}
              >
                <path d="M2.5 7.4 L5.6 10.5 L11.5 3.8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {offer && (
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 14 14"
                  fill="none"
                  aria-hidden
                  className="hidden [@media(hover:hover)]:group-hover/rack:block"
                >
                  <path d="M2.8 7h8.4" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
                </svg>
              )}
            </>
          ) : (
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
              <path d="M7 2.5v9M2.5 7h9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          )}
        </span>
      }
    />
    </div>
  );
}
