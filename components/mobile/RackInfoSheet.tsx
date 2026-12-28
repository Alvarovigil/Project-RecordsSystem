"use client";

import { genreLabel } from "@/lib/doors";
import Sheet from "@/components/ui/Sheet";
import { portraitOf } from "@/lib/collection-portrait";
import { cleanArtist } from "@/lib/artist";
import type { Vinyl } from "@/lib/types";

/**
 * Qué hay dentro de este rack, en el móvil.
 *
 * Esta información existía y solo se podía ver en un escritorio: el panel de
 * racks de la versión grande imprime una tabla — discos, última incorporación,
 * género que más pesa, décadas — que en el teléfono no tenía ninguna puerta.
 * Y el teléfono es donde vive esta aplicación.
 *
 * No es la misma tabla. Es el mismo retrato que hace el perfil de una
 * colección entera, aplicado a un cajón: lo que hay dentro dicho en tarjetas,
 * con el mismo lenguaje que el resto de la aplicación en lugar de una tabla de
 * dos columnas. Un rack tiene forma igual que la tiene una estantería, y
 * enseñársela a quien lo montó es la mitad de la gracia de haberlo montado.
 */
export default function RackInfoSheet({
  open,
  onClose,
  title,
  records,
  newest,
  editLabel = "Editar el rack",
  onEdit,
  menu,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  records: Vinyl[];
  /** el último que entró: `records` llega ya ordenado y no lo dice */
  newest?: Vinyl;
  /** «Editar colección» y no «Editar el rack», donde toca */
  editLabel?: string;
  onEdit?: () => void;
  /** sus tres puntos, al lado de editar */
  menu?: React.ReactNode;
}) {
  const portrait = portraitOf(records);
  const artists = new Set(records.map((v) => cleanArtist(v.artist)).filter(Boolean)).size;

  const facts: { k: string; v: string; note?: string }[] = [
    { k: "Discos", v: String(records.length), note: `${artists} ${artists === 1 ? "artista" : "artistas"}` },
  ];
  if (newest) facts.push({ k: "Lo último", v: newest.title, note: cleanArtist(newest.artist) });
  if (portrait.genre)
    facts.push({ k: "Sobre todo", v: genreLabel(portrait.genre.name) ?? portrait.genre.name, note: `${portrait.genre.share}% de los discos` });
  if (portrait.decade)
    facts.push({ k: "Su década", v: portrait.decade.label, note: `${portrait.decade.count} ${portrait.decade.count === 1 ? "disco" : "discos"}` });
  if (portrait.label)
    facts.push({ k: "Sello que repite", v: portrait.label.name, note: `${portrait.label.count} ${portrait.label.count === 1 ? "vez" : "veces"}` });
  if (portrait.span) facts.push({ k: "De", v: `${portrait.span.from} a ${portrait.span.to}` });

  return (
    <Sheet open={open} onClose={onClose} title={title} size="tall" width={420} done>
      <div className="px-5 pb-6 pt-2">
        <ul className="grid grid-cols-2 gap-2.5">
          {facts.map((f) => (
            <li key={f.k} className="rounded-lg bg-fill-subtle px-4 py-3.5">
              <p className="label text-content-faint">{f.k}</p>
              <p className="mt-1.5 truncate text-body leading-snug text-paper">{f.v}</p>
              {f.note && <p className="mt-0.5 truncate text-caption text-content-muted">{f.note}</p>}
            </li>
          ))}
        </ul>

        {(onEdit || menu) && (
          <div className="mt-5 flex gap-2.5">
            {onEdit && (
              <button
                onClick={onEdit}
                className="pressable h-11 flex-1 rounded-full bg-fill text-sub font-medium text-paper transition-colors hover:bg-fill-strong"
              >
                {editLabel}
              </button>
            )}
            {menu}
          </div>
        )}
      </div>
    </Sheet>
  );
}
