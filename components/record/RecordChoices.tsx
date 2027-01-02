"use client";

import { useEffect, useState } from "react";
import { DiscIcon, SleeveIcon } from "@/components/record/RecordIcons";
import { SheetRow } from "@/components/ui/Sheet";
import { colourIn, knownEditions, loadEditions } from "@/lib/editions-client";
import type { Editions } from "@/lib/editions";
import type { Vinyl } from "@/lib/types";

/**
 * Qué portada y qué edición es la tuya, en los tres puntos de un disco.
 *
 * Las mismas dos filas en el menú del ordenador y en la hoja del teléfono. La
 * de la edición dice de qué color es la tuya o, si es negra, entre cuántas
 * eliges. Si el disco solo salió una vez, no sale.
 *
 * Eso se decide al abrir, con lo que ya se sepa: si la respuesta llega con el
 * menú delante, la fila se apaga en su sitio, y nada se mueve bajo el ratón.
 */
export default function RecordChoices({
  vinyl,
  onCover,
  onEdition,
}: {
  vinyl: Vinyl;
  onCover?: () => void;
  onEdition?: () => void;
}) {
  const id = onEdition ? vinyl.discogsId : null;
  const [atOpen] = useState(() => ({ id, all: id ? knownEditions(id) : null }));
  const [found, setFound] = useState<{ id: number | null; all: Editions | null }>(atOpen);
  useEffect(() => {
    if (!id) return;
    let alive = true;
    void loadEditions(id).then((all) => alive && setFound({ id, all }));
    return () => {
      alive = false;
    };
  }, [id]);
  const all = found.id === id ? found.all : null;
  const mine = all?.editions.find((e) => e.id === id);
  const only = all?.total === 1;
  const hidden = only && atOpen.id === id && atOpen.all?.total === 1;

  return (
    <>
      {onCover && <SheetRow icon={<SleeveIcon />} label="Cambiar la portada" onClick={onCover} />}
      {id && onEdition && !hidden && (
        <SheetRow
          icon={<DiscIcon />}
          label="Cambiar la edición"
          detail={
            only ? (
              "Solo hay una"
            ) : all ? (
              ((mine && colourIn(mine)) ?? (
                <>
                  {all.total}
                  <span className="sr-only"> ediciones</span>
                </>
              ))
            ) : undefined
          }
          disabled={only}
          onClick={onEdition}
        />
      )}
    </>
  );
}
