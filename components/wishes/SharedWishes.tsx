"use client";

import { useState } from "react";
import RecordGrid, { RecordTile } from "@/components/record/RecordGrid";
import Avatar from "@/components/ui/Avatar";
import { artistText, labelText } from "@/lib/record-text";
import { type SharedRecord, type SharedWishes as Wishes, wishWords } from "@/lib/wish-link";
import { MakeYours } from "./MakeYours";
import WishSheet from "./WishSheet";
import { sleeveOf } from "./sleeve";

/**
 * Con pocos discos la página se estrecha en vez de dejar huecos: uno se
 * enseña grande y tres llenan su fila. A partir de cinco, la cuadrícula de
 * siempre.
 */
const FEW: Record<number, { page: string; grid: string }> = {
  0: { page: "max-w-[28rem]", grid: "" },
  1: { page: "max-w-[28rem]", grid: "!grid-cols-1" },
  2: { page: "max-w-[36rem]", grid: "!grid-cols-2" },
  3: { page: "max-w-[48rem]", grid: "md:!grid-cols-3" },
  4: { page: "max-w-[60rem]", grid: "sm:!grid-cols-2 md:!grid-cols-4" },
};

/** La lista de deseos de alguien, para quien la abre sin cuenta. */
export default function SharedWishes({ wishes }: { wishes: Wishes }) {
  const { name, avatar, records } = wishes;
  const [open, setOpen] = useState(false);
  // se queda puesto al cerrar: la hoja lo sigue enseñando mientras se va
  const [record, setRecord] = useState<SharedRecord | null>(null);
  const few = FEW[records.length];

  return (
    <div className="flex min-h-screen-d flex-col bg-ink text-paper">
      <main
        className={`page-measure mx-auto w-full flex-1 pb-10 ${few?.page ?? "max-w-[calc(var(--measure-content)+2*var(--gutter))]"}`}
        style={{ paddingTop: "calc(var(--safe-top) + clamp(1.5rem, 5vw, 3.5rem))" }}
      >
        <header className="flex items-center gap-3">
          <Avatar name={name} src={avatar} size="md" />
          <div className="min-w-0">
            <h1 className="text-title font-medium leading-tight [overflow-wrap:anywhere] [text-wrap:balance]">
              Los deseos de {name}
            </h1>
            <p className="mt-0.5 text-sub text-content-muted">{wishWords(wishes).description}</p>
          </div>
        </header>

        {records.length === 0 && (
          <p className="mt-6 max-w-[38ch] text-sub text-content-muted">
            Guarda este enlace: cuando añada alguno, lo verás aquí.
          </p>
        )}
        {records.length > 0 && (
          /* La tarjeta de siempre, con el artista en caja baja: aquí la lee
             quien no sabe cuál de las dos líneas es cuál, y luego la busca. */
          <RecordGrid
            width="content"
            className={`mt-7 md:mt-9 [&_.uppercase]:text-caption [&_.uppercase]:normal-case [&_.uppercase]:tracking-normal [&_.uppercase]:text-content-secondary [&_li>p]:text-content-muted ${few?.grid ?? ""}`}
          >
            {records.map((r, i) => (
              <RecordTile
                key={i}
                src={sleeveOf(r)}
                title={r.title}
                subtitle={artistText(r.artist)}
                note={factsOf(r)}
                eager={i < 6}
                onOpen={() => {
                  setRecord(r);
                  setOpen(true);
                }}
              />
            ))}
          </RecordGrid>
        )}
      </main>
      <MakeYours />
      <WishSheet record={record} open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

/** el país se queda para la ficha: aquí no cabe en un teléfono y saldría cortado */
const factsOf = (r: SharedRecord) => [r.year, labelText(r.label)].filter(Boolean).join(" · ") || null;
