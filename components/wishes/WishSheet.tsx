"use client";

import { useEffect, useState } from "react";
import Button from "@/components/ui/Button";
import RetryImg from "@/components/ui/RetryImg";
import Sheet from "@/components/ui/Sheet";
import { largeCover } from "@/lib/cover";
import { countryLabel } from "@/lib/doors";
import { copy } from "@/lib/platform";
import { artistText, labelText } from "@/lib/record-text";
import type { SharedRecord } from "@/lib/wish-link";
import { PLAIN, sleeveOf } from "./sleeve";

/** Un disco de la lista, en grande y con lo que hace falta para encontrarlo en una tienda. */
export default function WishSheet({
  record,
  open,
  onClose,
}: {
  record: SharedRecord | null;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} size="auto" width={400} bare label={record ? `${record.title}, de ${artistText(record.artist)}` : "Disco"}>
      {record && <Wish record={record} onClose={onClose} />}
    </Sheet>
  );
}

/** lo que se sabe de la edición; lo que no, no se enseña */
export const factsOf = (r: SharedRecord) =>
  [
    { label: "Año", value: r.year },
    { label: "Sello", value: labelText(r.label) },
    { label: "País", value: countryLabel(r.country) },
  ].filter((f) => f.value);

function Wish({ record, onClose }: { record: SharedRecord; onClose: () => void }) {
  const cover = sleeveOf(record);
  const artist = artistText(record.artist);
  const facts = factsOf(record);

  return (
    <div className="px-5 pb-5 pt-2.5 md:pt-5">
      <span className="sheet-grabber mx-auto mb-3.5 block md:hidden" aria-hidden />
      {/* debajo, la pequeña, que ya está descargada; y si no llega ninguna, la funda lisa */}
      <div
        className="mx-auto aspect-square max-w-[min(100%,46svh)] bg-cover"
        style={{ backgroundImage: `url("${cover}"), url("${PLAIN}")` }}
      >
        <RetryImg
          src={largeCover(cover)}
          fallback={<></>}
          alt={`Portada de ${record.title}`}
          className="h-full w-full object-cover"
        />
      </div>
      <h2 className="mt-4 text-heading font-medium leading-tight text-paper [overflow-wrap:anywhere]">{record.title}</h2>
      <p className="mt-1 text-body text-content-secondary [overflow-wrap:anywhere]">{artist}</p>
      {facts.length > 0 && (
        <dl className="mt-3.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-caption">
          {facts.map((f) => (
            <div key={f.label} className="contents">
              <dt className="text-content-muted">{f.label}</dt>
              <dd className="text-content-secondary [overflow-wrap:anywhere]">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="mt-5 flex items-center justify-between gap-2">
        <CopyName key={`${artist} ${record.title}`} record={record} />
        <Button variant="ghost" size="sm" onClick={onClose}>
          Cerrar
        </Button>
      </div>
    </div>
  );
}

const SAYS = { idle: "Copiar para buscarlo", done: "Copiado", failed: "No se ha podido copiar" };

/** «artista – título», que es lo que se pega en el buscador de una tienda */
export function useCopyName(record: Pick<SharedRecord, "artist" | "title">) {
  const text = `${artistText(record.artist)} – ${record.title}`;
  const [state, setState] = useState<keyof typeof SAYS>("idle");
  useEffect(() => {
    if (state === "idle") return;
    const t = setTimeout(() => setState("idle"), 2200);
    return () => clearTimeout(t);
  }, [state]);
  return { says: SAYS[state], run: async () => setState((await copy(text)) ? "done" : "failed") };
}

export function CopyName({
  record,
  variant,
}: {
  record: Pick<SharedRecord, "artist" | "title">;
  variant?: "secondary" | "ghost";
}) {
  const { says, run } = useCopyName(record);
  return (
    <Button size="sm" variant={variant} onClick={run}>
      <span aria-live="polite">{says}</span>
    </Button>
  );
}
