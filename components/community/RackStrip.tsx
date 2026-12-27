"use client";

import LayerLink from "@/components/ui/LayerLink";
import RetryImg from "@/components/ui/RetryImg";
import Skeleton from "@/components/ui/Skeleton";
import type { ListWithRecord } from "@/lib/data/types";
import ListCard from "./ListCard";

/**
 * Un rack en un perfil: su cajón, como en todas partes, y al lado lo que lleva
 * dentro.
 *
 * En una estantería ajena lo que se busca es qué hay, y el cajón solo enseña la
 * portada de delante. Las siguientes van fuera, del tamaño del cajón.
 */
export default function RackStrip({
  list,
  covers,
  mine = false,
  showOwner = false,
  canLike = true,
}: {
  list: ListWithRecord & { saves?: number; likes?: number };
  /** lo último primero */
  covers: string[];
  mine?: boolean;
  showOwner?: boolean;
  canLike?: boolean;
}) {
  return (
    <article className={ROW}>
      <ListCard list={list} mine={mine} covers={covers} canLike={canLike} showOwner={showOwner} wrap />
      {list.itemCount > 1 && (
        /* el cajón de al lado ya es el enlace: este es el mismo, para el ratón y el dedo */
        <LayerLink
          href={`/u/${list.owner.username}/${list.slug}`}
          tabIndex={-1}
          aria-hidden
          className="pressable block sm:col-span-3 xl:col-span-5"
        >
          {/* la primera ya está en el cajón */}
          <Covers covers={covers.slice(1)} count={list.itemCount - 1} />
        </LayerLink>
      )}
    </article>
  );
}

const ROW = "grid grid-cols-2 gap-4 border-t border-line pt-5 max-sm:[li:first-child>&]:border-0 max-sm:[li:first-child>&]:pt-0 sm:grid-cols-4 sm:gap-6 sm:pt-6 xl:grid-cols-6";

/** cuatro en cuadro en el teléfono, tres en fila en mediano y cinco en ancho */
function Covers({ covers, count }: { covers: string[]; count: number }) {
  return (
    <span className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 sm:gap-6 xl:grid-cols-5">
      {Array.from({ length: Math.min(count, 5) }).map((_, i) => (
        <span key={i} className={`aspect-square ${i === 3 ? "sm:hidden xl:block" : i === 4 ? "hidden xl:block" : ""}`}>
          {covers[i] ? (
            <RetryImg src={covers[i]} alt="" loading="lazy" className="h-full w-full rounded-[3px] object-cover" />
          ) : (
            <span className="block h-full w-full rounded-[3px] bg-fill-subtle" />
          )}
        </span>
      ))}
    </span>
  );
}

export function SkeletonRackStrips({ n = 3 }: { n?: number }) {
  return (
    <div aria-hidden className="space-y-8 sm:space-y-10">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className={ROW}>
          <Skeleton className="aspect-square w-full" radius={3} />
          <div className="sm:col-span-3 xl:col-span-5">
            <Covers covers={[]} count={5} />
          </div>
        </div>
      ))}
    </div>
  );
}
