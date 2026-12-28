"use client";

import type { ListVisibility } from "@/lib/data/types";
import { useEffect, useMemo, useRef, useState } from "react";
import Sheet from "@/components/ui/Sheet";
import RackChoice from "@/components/community/RackChoice";
import { NewRackRow } from "@/components/community/RackRow";
import type { Collection } from "@/lib/collections";
import type { Vinyl } from "@/lib/types";

/**
 * Where this record lives, and everywhere it could.
 *
 * The old sheet was a menu: a list of rack names, a count on the right, and a
 * tick beside the ones that already held the record. Pressing a rack you were
 * already in did nothing you could see. So it answered "which rack shall I add
 * this to" and nothing else — and that is the smaller half of the question
 * somebody has when they open it. The other half is "where is this, actually",
 * and after that, "take it out of that one".
 *
 * So the racks it is already in come first, under their own heading, with a
 * filled check that removes on press. Everything else follows with a plus.
 * One list, two states, and every row does something.
 *
 * Two things it deliberately keeps from being a database view: each rack
 * carries the cover of a record inside it, so the list is made of sleeves
 * rather than of names; and the collection is shown but cannot be unticked —
 * it is not a rack you put things in, it is everything you own that you are
 * not still hunting, so leaving it is done by wanting the record, not by
 * pressing a check here.
 */
export default function SaveSheet({
  open,
  onClose,
  vinyl,
  collections,
  /** resolves a record id to a cover, so a rack can show what is in it */
  coverOf,
  onAdd,
  onRemove,
  onCreateList,
}: {
  open: boolean;
  onClose: () => void;
  vinyl: Vinyl;
  collections: Collection[];
  coverOf?: (vinylId: string) => string | null;
  onAdd: (listId: string) => void;
  onRemove: (listId: string) => void;
  /** crea el rack y devuelve su id: este disco entra con él */
  onCreateList?: (name: string, visibility?: ListVisibility) => Promise<string> | string;
}) {
  const [filter, setFilter] = useState("");

  /* Dónde estaba al abrir. Marcar un rack enciende su marca y no lo mueve de
     grupo: la lista no puede correrse debajo del dedo que va a por el siguiente. */
  const [atOpen, setAtOpen] = useState<Set<string>>(new Set());
  const latest = useRef(collections);
  latest.current = collections;
  useEffect(() => {
    if (open)
      setAtOpen(new Set(latest.current.filter((c) => c.vinylIds.includes(vinyl.id)).map((c) => c.id)));
  }, [open, vinyl.id]);

  const { inside, outside } = useMemo(() => {
    const norm = (s: string) =>
      s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    const q = norm(filter.trim());
    const shown = q ? collections.filter((c) => norm(c.name).includes(q)) : collections;
    return {
      inside: shown.filter((c) => atOpen.has(c.id)),
      outside: shown.filter((c) => !atOpen.has(c.id)),
    };
  }, [collections, atOpen, filter]);

  // a filter is help above a dozen rows and clutter below it
  const searchable = collections.length > 8;

  const Row = ({ c }: { c: Collection }) => (
    <li>
      <RackChoice rack={c} held={c.vinylIds.includes(vinyl.id)} coverOf={coverOf} onAdd={() => onAdd(c.id)} onRemove={() => onRemove(c.id)} />
    </li>
  );

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Guardar en"
      subtitle={vinyl.title}
      size="tall"
      width={420}
      done
    >
      {/* No scroller of its own: PhoneSheet already wraps its children in one,
          and a second inside it is two things that can be dragged. */}
      <div className="pb-6">
        {searchable && (
          <div className="px-3 pb-3 pt-1">
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Buscar un rack"
              aria-label="Buscar un rack"
              className="h-11 w-full rounded-control bg-fill-subtle px-3.5 text-body text-content outline-none placeholder:text-content-faint"
            />
          </div>
        )}

        {inside.length > 0 && (
          <>
            <Heading>Guardado en</Heading>
            <ul className="flex flex-col gap-1 px-3">
              {inside.map((c) => (
                <Row key={c.id} c={c} />
              ))}
            </ul>
          </>
        )}

        {outside.length > 0 && (
          <>
            <Heading>Añadir a</Heading>
            <ul className="flex flex-col gap-1 px-3">
              {outside.map((c) => (
                <Row key={c.id} c={c} />
              ))}
            </ul>
          </>
        )}

        {inside.length === 0 && outside.length === 0 && (
          <p className="px-5 py-8 text-sub text-content-muted">
            Ningún rack con ese nombre.
          </p>
        )}

        {/**
         * Crear un rack desde aquí, con este disco ya dentro.
         *
         * Era un enlace en la esquina de la cabecera que te sacaba a otra
         * pantalla, y el disco que tenías delante se quedaba atrás: había que
         * crear el rack, volver a buscarlo y guardarlo. El sitio de esta fila
         * es el final de la lista, porque es lo que se hace cuando ninguno de
         * los de arriba valía — y el disco entra con ella, que es la razón de
         * estar creándola.
         */}
        {onCreateList && (
          <div className="px-3 pt-3">
            <NewRackRow
              hint={`Se creará con ${vinyl.title} dentro`}
              askWho
              onCreate={async (name, visibility) => {
                const id = await onCreateList(name, visibility);
                if (id) onAdd(id);
              }}
            />
          </div>
        )}
      </div>
    </Sheet>
  );
}

function Heading({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="px-4 pb-2 pt-4 label text-content-muted">
      {children}
    </h3>
  );
}
