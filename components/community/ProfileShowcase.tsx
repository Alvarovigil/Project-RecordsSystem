"use client";

import { Cover } from "@/components/ui/Avatar";
import { coverFor } from "@/lib/cover";
import { cleanArtist } from "@/lib/artist";
import type { Vinyl } from "@/lib/types";
import Rail from "@/components/ui/Rail";

import { SleeveWithDisc } from "@/components/record/Disc";
import Ruled from "./Ruled";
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
  onEdit,
}: {
  records: Vinyl[];
  onOpen: (v: Vinyl) => void;
  mine: boolean;
  /** solo en el tuyo: cambiar con qué te presentas */
  onEdit?: () => void;
}) {
  if (records.length === 0)
    return mine && onEdit ? (
      /* Un hueco que invita, y no una sección que no existe: los tres discos
         son lo primero que ve quien entra a tu perfil, y no tenerlos elegidos
         es la única cosa de esta pantalla que merece pedirse. */
      <section className="pb-12">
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
    <Ruled
      title={mine ? "Tus discos favoritos" : "Sus discos favoritos"}
      className="pb-12"
      action={
        mine &&
        onEdit && (
          <button onClick={onEdit} className="pressable hit text-sub text-content-muted transition-colors hover:text-paper">
            Cambiar
          </button>
        )
      }
    >
      {/* La funda con su vinilo de verdad asomando, el mismo de la ficha: al
          pasar por encima sale un poco más y gira. */}
      <ul className="mt-5 grid max-w-[88rem] grid-cols-3 gap-x-2 sm:mt-6 sm:gap-x-6">
        {records.map((v) => (
          <li key={v.id} className="min-w-0">
            <button onClick={() => onOpen(v)} className="sleeve-shown block w-full text-left">
              <SleeveWithDisc
                discogsId={v.discogsId}
                cover={coverFor(v)}
                title={v.title}
                artist={cleanArtist(v.artist)}
                playing={false}
              >
                <Cover src={coverFor(v)} eager className="aspect-square w-full rounded-[3px]" />
              </SleeveWithDisc>
              <span className="mt-3 block truncate text-sub font-medium text-paper sm:text-body">{v.title}</span>
              <span className="block truncate text-caption text-content-muted sm:text-sub">{cleanArtist(v.artist)}</span>
            </button>
          </li>
        ))}
      </ul>
    </Ruled>
  );
}

/** Portadas en fila, para pasarlas: lo que tenéis en común, lo último. */
export function CoverRail({
  title,
  records,
  onOpen,
}: {
  title: string;
  records: Vinyl[];
  onOpen: (v: Vinyl) => void;
}) {
  if (records.length === 0) return null;
  return (
    <Ruled title={title} className="pb-12">
      <Rail label={title} arrowTop="calc(var(--rail-cover) / 2)" className="mt-5 flex gap-3 pb-2 sm:gap-4">
        {records.map((v) => (
          <li key={v.id} className="w-rail-cover shrink-0 snap-start">
            <button onClick={() => onOpen(v)} className="pressable block w-full text-left">
              <Cover src={coverFor(v)} className="aspect-square w-full rounded-[3px]" />
              <span className="mt-2 block truncate text-caption text-content-secondary">{v.title}</span>
              <span className="block truncate text-caption text-content-muted">{cleanArtist(v.artist)}</span>
            </button>
          </li>
        ))}
      </Rail>
    </Ruled>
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
    <CoverRail
      title={records.length === 1 ? "Un disco que tenéis los dos" : `${records.length} discos que tenéis los dos`}
      records={records.slice(0, 20)}
      onOpen={onOpen}
    />
  );
}
