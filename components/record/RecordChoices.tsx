"use client";

import { useEffect, useState } from "react";
import RetryImg from "@/components/ui/RetryImg";
import { SheetRow } from "@/components/ui/Sheet";
import { coverFor } from "@/lib/cover";
import { colourIn, discsIn, loadEditions } from "@/lib/editions-client";
import type { Editions } from "@/lib/editions";
import type { Vinyl } from "@/lib/types";

/**
 * Qué portada y qué edición es la tuya, en los tres puntos de un disco.
 *
 * Las mismas dos filas en el menú del ordenador y en la hoja del teléfono. La
 * de la edición dice cuál tienes ahora y de qué color es; si el disco solo
 * salió una vez no hay nada que elegir, y la fila lo dice en vez de abrirse.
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
  const [found, setFound] = useState<{ id: number; all: Editions | null } | null>(null);
  useEffect(() => {
    if (!id) return;
    let alive = true;
    void loadEditions(id).then((all) => alive && setFound({ id, all }));
    return () => {
      alive = false;
    };
  }, [id]);
  const here = found?.id === id ? found : null;
  const mine = here?.all?.editions.find((e) => e.id === id);
  const only = here?.all?.total === 1;

  return (
    <>
      {onCover && (
        <SheetRow
          icon={<RetryImg src={coverFor(vinyl)} alt="" className="h-6 w-6 max-w-none rounded-[2px] object-cover" />}
          label="Cambiar la portada"
          onClick={onCover}
        />
      )}
      {id && onEdition && (
        <SheetRow
          icon={<DiscDot colours={mine ? discsIn(mine).flatMap((d) => d.look.colors.map((c) => c.hex)) : []} />}
          label={only ? "Solo hay una edición" : "Cambiar la edición"}
          detail={mine && !only ? (colourIn(mine) ?? here?.all?.total) : undefined}
          disabled={only}
          onClick={onEdition}
        />
      )}
    </>
  );
}

/** un vinilo del tamaño de un icono, con sus colores */
function DiscDot({ colours }: { colours: string[] }) {
  const [a = "#0d0d0e", b = a] = colours;
  return (
    <span
      aria-hidden
      className="relative block h-6 w-6 shrink-0 rounded-full ring-1 ring-inset ring-paper/25"
      style={{ background: `linear-gradient(90deg, ${a} 50%, ${b} 50%)` }}
    >
      <span className="absolute inset-[8px] rounded-full bg-paper/85" />
    </span>
  );
}
