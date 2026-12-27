"use client";

import { Cover } from "@/components/ui/Avatar";
import { coverFor } from "@/lib/cover";
import { cleanArtist } from "@/lib/artist";
import type { Vinyl } from "@/lib/types";
import Rail from "@/components/ui/Rail";

import { SleeveWithDisc } from "@/components/record/Disc";
import { FRAME, FRAME_TEXT, FRAME_TITLE } from "./frame";
/**
 * Tus tres: los discos con los que alguien decide presentarse.
 *
 * Los elige la persona, no un algoritmo. La aplicación sabe perfectamente
 * cuáles coloca más veces y eso es un dato interesante, pero no es lo mismo:
 * uno describe una estantería y el otro presenta a alguien. Y «los que más
 * colocas» tampoco se entendía — hacía falta conocer el funcionamiento interno
 * de la aplicación para leer el titular de una sección.
 *
 * Un perfil se abría con «38 discos · 6 racks · 12 seguidores», que es la ficha
 * de un inventario. Nadie decide seguir a alguien por su inventario: se decide
 * por lo que tiene, y basta ver tres portadas para saber si esa persona te
 * interesa — más rápido que cualquier cifra y más honesto que una biografía.
 *
 * Tres y no seis: cuatro ya es una rejilla, y una rejilla se hojea. Tres se
 * miran de uno en uno.
 */
export function Standouts({
  records,
  onOpen,
  mine,
  chosen,
  onEdit,
}: {
  records: Vinyl[];
  onOpen: (v: Vinyl) => void;
  mine: boolean;
  /** los ha elegido; si no, salen de los que en más racks ha puesto */
  chosen: boolean;
  /** solo en el tuyo: cambiar con qué te presentas */
  onEdit?: () => void;
}) {
  if (records.length === 0)
    return mine && onEdit ? (
      /* Un hueco que invita, y no una sección que no existe: los tres discos
         son lo primero que ve quien entra a tu perfil, y no tenerlos elegidos
         es la única cosa de esta pantalla que merece pedirse. */
      <section className="pb-4 sm:pb-6">
        <button
          onClick={onEdit}
          className="pressable flex w-full items-center gap-3 border border-dashed border-line-strong px-4 py-5 text-left transition-colors hover:border-line-focus"
        >
          <span className="flex shrink-0 gap-1.5">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-9 w-9 rounded-[3px] border border-dashed border-line-strong" />
            ))}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-body text-paper">Elige tus tres discos favoritos</span>
            <span className="block text-caption text-content-muted">
              Serán lo primero que se vea en tu perfil.
            </span>
          </span>
        </button>
      </section>
    ) : null;

  return (
    <CoverFrame
      title={mine ? "Tus discos favoritos" : chosen ? "Sus discos favoritos" : "Tres de sus discos"}
      note={
        mine
          ? "Los que has elegido para tu perfil"
          : chosen
            ? "Elegidos para presentar su colección"
            : "Para hacerte una idea de su colección"
      }
      records={records}
      onOpen={onOpen}
      withDisc
      action={
        mine &&
        onEdit && (
          <button onClick={onEdit} className="pressable hit mt-3 text-sub text-content-muted transition-colors hover:text-paper">
            Cambiar
          </button>
        )
      }
    />
  );
}

/**
 * Unos discos en su marco: el título centrado y tres portadas al lado.
 *
 * Si hay más de tres, se pasan de lado y la cuarta asoma cortada por el borde
 * del marco: las tres primeras caen justo donde caen las de los otros marcos.
 */
export function CoverFrame({
  title,
  note,
  records,
  onOpen,
  action,
  withDisc = false,
}: {
  title: string;
  note: string;
  records: Vinyl[];
  onOpen: (v: Vinyl) => void;
  action?: React.ReactNode;
  /** con su vinilo de verdad asomando de la funda */
  withDisc?: boolean;
}) {
  if (records.length === 0) return null;
  return (
    <section className={`${FRAME} mb-4 sm:mb-6`}>
      <div className={FRAME_TEXT}>
        <h2 className={FRAME_TITLE}>{title}</h2>
        <p className="mt-1.5 text-sub text-content-secondary">{note}</p>
        {action}
      </div>

      <div className="rail-framed min-w-0 sm:col-span-3">
        {/* a media portada: debajo de ella van dos líneas de texto */}
        <Rail label={title} arrowTop="calc((100% - 2.9rem) / 2)" className="flex gap-2 sm:gap-5">
          {records.map((v, i) => (
            <li key={v.id} className="w-[calc((100%-1rem)/3)] shrink-0 snap-start sm:w-[calc((100%-2.5rem)/3)]">
              <button
                onClick={() => onOpen(v)}
                className={`pressable block w-full text-left ${withDisc ? "sleeve-shown" : ""}`}
              >
                {withDisc ? (
                  <SleeveWithDisc
                    discogsId={v.discogsId}
                    cover={coverFor(v)}
                    title={v.title}
                    artist={cleanArtist(v.artist)}
                    playing={false}
                  >
                    <Cover src={coverFor(v)} eager className="aspect-square w-full rounded-[3px]" />
                  </SleeveWithDisc>
                ) : (
                  <Cover src={coverFor(v)} eager={i < 3} className="aspect-square w-full rounded-[3px]" />
                )}
                <span className="mt-2.5 block truncate text-sub font-medium text-paper">{v.title}</span>
                <span className="block truncate text-caption text-content-muted">{cleanArtist(v.artist)}</span>
              </button>
            </li>
          ))}
        </Rail>
      </div>
    </section>
  );
}

/**
 * Lo que tenéis los dos.
 *
 * Es la razón de ser de la aplicación puesta en una fila: no «esta persona
 * tiene 38 discos», sino «esta persona y tú tenéis nueve discos en común, y
 * mira cuáles». Un desconocido con nueve discos tuyos deja de ser un
 * desconocido — es exactamente el momento en el que alguien pulsa seguir.
 */
export function InCommon({
  records,
  onOpen,
}: {
  records: Vinyl[];
  onOpen: (v: Vinyl) => void;
}) {
  return (
    <CoverFrame
      title="Discos en común"
      note={records.length === 1 ? "Hay un disco que tenéis los dos" : `Hay ${records.length} discos que tenéis los dos`}
      records={records.slice(0, 20)}
      onOpen={onOpen}
    />
  );
}
