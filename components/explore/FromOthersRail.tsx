"use client";

import { coverFor } from "@/lib/cover";
import type { ListWithRecord } from "@/lib/data/types";
import type { Vinyl } from "@/lib/types";
import Rail from "@/components/ui/Rail";

import RetryImg from "@/components/ui/RetryImg";
export type Find = {
  vinyl: Vinyl;
  /** de qué rack o colección ha salido, y de quién: es la mitad del hallazgo */
  from: ListWithRecord;
};

/**
 * Lo que hay en las estanterías de otros y no está en la tuya.
 *
 * Esta es la pantalla entera de Rackr en una fila. Las listas de tendencias
 * dicen qué está buscando el mundo, que es un dato de mercado y podría estar
 * en cualquier aplicación; esto dice **qué tiene esta gente que tú no**, que es
 * la pregunta que da origen al proyecto y la única que no se puede responder
 * en ningún otro sitio.
 *
 * Y no es un descubrimiento anónimo: cada portada trae puesto de dónde sale.
 * Un disco suelto es una recomendación; un disco con «del rack Domingos largos,
 * de Marta» es una puerta — se entra por el disco y se acaba en la colección de
 * alguien, que es exactamente el recorrido que esta aplicación existe para
 * provocar.
 *
 * Cuáles salen cada día lo decide `lib/explore-day`; aquí solo se pintan.
 */
export default function FromOthersRail({
  finds,
  onOpen,
}: {
  finds: Find[];
  /** y el carril entero, para poder seguir por él */
  onOpen: (find: Find, all: Vinyl[]) => void;
}) {
  return (
    <Rail label="Discos" arrowTop="calc(var(--rail-cover) / 2)" className="mt-4 flex gap-3.5 pb-2">
      {finds.map((f) => (
        <li key={f.vinyl.id} className="w-rail-cover shrink-0 snap-start">
          <button onClick={() => onOpen(f, finds.map((x) => x.vinyl))} className="pressable block w-full text-left">
            <RetryImg
              src={coverFor(f.vinyl)}
              alt=""
              loading="lazy"
              className="aspect-square w-full rounded-[3px] object-cover"
            />
            <span className="mt-2.5 block truncate text-sub font-medium text-paper">
              {f.vinyl.title}
            </span>
            {/* un escalón por encima de la línea del rack: el artista es parte
                del disco, de dónde sale es contexto */}
            <span className="block truncate text-sub text-content-secondary">
              {f.vinyl.artist}
            </span>
            {/* De quién es, que es lo que lo convierte en una puerta. El rack se
                quitó: casi nunca cabía, y al abrir el disco salen todos. */}
            <span className="mt-1 block truncate text-caption text-content-muted">
              De {f.from.owner.displayName}
            </span>
          </button>
        </li>
      ))}
    </Rail>
  );
}
