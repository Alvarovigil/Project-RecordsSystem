"use client";

import LayerLink from "@/components/ui/LayerLink";
import RetryImg from "@/components/ui/RetryImg";
import type { ListWithRecord } from "@/lib/data/types";
import { listTitleFor } from "@/lib/list-title";
import ListMetrics from "./ListMetrics";

/**
 * Un rack en un perfil: un marco de lado a lado, su nombre y lo último que ha
 * entrado.
 *
 * En una estantería ajena lo que se busca es qué hay dentro, y el cajón solo
 * enseña una portada. Aquí se ven cinco sin abrirlo. El cajón sigue siendo el
 * rack en todas las demás pantallas, donde es un objeto entre otros.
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
    <article className="group relative grid gap-3 border border-line-strong p-3 transition-colors duration-fast hover:border-line-focus sm:grid-cols-4 sm:gap-4 sm:p-4 lg:grid-cols-6">
      <div className="flex min-w-0 flex-col justify-between gap-3">
        <div className="min-w-0">
          {/* el enlace es el marco entero; el corazón va por encima */}
          <LayerLink
            href={`/u/${list.owner.username}/${list.slug}`}
            className="line-clamp-3 break-words text-heading font-medium leading-tight text-paper after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-line-focus"
          >
            {listTitleFor(list, mine)}
          </LayerLink>
          <p className="mt-1 text-sub text-content-muted">
            {showOwner && `${list.owner.displayName} · `}
            {list.itemCount} {list.itemCount === 1 ? "disco" : "discos"}
          </p>
        </div>
        <div className="relative z-10 self-start">
          <ListMetrics listId={list.id} saves={list.saves ?? 0} likes={list.likes ?? 0} canLike={canLike} />
        </div>
      </div>
      <Covers covers={covers} count={list.itemCount} />
    </article>
  );
}

/** cinco en pantalla ancha y tres donde no caben; el hueco, mientras llegan */
function Covers({ covers, count }: { covers: string[]; count: number }) {
  return (
    <div aria-hidden className="grid grid-cols-3 gap-2 sm:col-span-3 sm:gap-4 lg:col-span-5 lg:grid-cols-5">
      {Array.from({ length: Math.min(count, 5) }).map((_, i) => (
        <span key={i} className={`aspect-square ${i > 2 ? "hidden lg:block" : ""}`}>
          {covers[i] ? (
            <RetryImg src={covers[i]} alt="" loading="lazy" className="h-full w-full rounded-[3px] object-cover" />
          ) : (
            <span className="block h-full w-full border border-line" />
          )}
        </span>
      ))}
    </div>
  );
}

export function SkeletonRackStrips({ n = 3 }: { n?: number }) {
  return (
    <div aria-hidden className="space-y-4 sm:space-y-6">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="grid gap-3 border border-line p-3 sm:grid-cols-4 sm:gap-4 sm:p-4 lg:grid-cols-6">
          <span className="h-16 sm:h-auto" />
          <Covers covers={[]} count={5} />
        </div>
      ))}
    </div>
  );
}
