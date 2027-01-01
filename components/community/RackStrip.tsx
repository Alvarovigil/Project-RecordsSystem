"use client";

import LayerLink from "@/components/ui/LayerLink";
import RackMark from "@/components/ui/RackMark";
import RetryImg from "@/components/ui/RetryImg";
import type { ListWithRecord } from "@/lib/data/types";
import { listTitleFor } from "@/lib/list-title";
import ListMetrics from "./ListMetrics";
import { FRAME, FRAME_TEXT, FRAME_TITLE } from "./frame";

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
    <article className={`${FRAME} relative transition-colors duration-fast hover:border-line-strong xl:grid-cols-6`}>
      <div className={FRAME_TEXT}>
        <div className="min-w-0">
          <span className="mb-3 flex justify-center">
            <RackMark cover={covers[0]} count={list.itemCount} />
          </span>
          {/* el enlace es el marco entero; el corazón va por encima */}
          <LayerLink
            href={`/u/${list.owner.username}/${list.slug}`}
            known={{ list, covers }}
            className={`${FRAME_TITLE} line-clamp-4 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-line-focus`}
          >
            {listTitleFor(list, mine)}
          </LayerLink>
          {showOwner && <p className="mt-1.5 truncate text-sub font-medium text-paper">de {list.owner.displayName}</p>}
          <p className="mt-1 text-sub text-content-secondary">
            {list.itemCount} {list.itemCount === 1 ? "disco" : "discos"}
          </p>
        </div>
        <div className="relative z-10 mt-3">
          <ListMetrics listId={list.id} saves={list.saves ?? 0} likes={list.likes ?? 0} canLike={canLike} people={mine || list.visibility !== "unlisted"} />
        </div>
      </div>
      <Covers covers={covers} count={list.itemCount} />
    </article>
  );
}

/** cinco en pantalla ancha y tres donde no caben; el hueco, mientras llegan */
function Covers({ covers, count }: { covers: string[]; count: number }) {
  return (
    <div aria-hidden className="grid grid-cols-3 gap-2 sm:col-span-3 sm:gap-5 xl:col-span-5 xl:grid-cols-5">
      {Array.from({ length: Math.min(count, 5) }).map((_, i) => (
        <span key={i} className={`aspect-square ${i > 2 ? "hidden xl:block" : ""}`}>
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
        <div key={i} className={`${FRAME} opacity-40 xl:grid-cols-6`}>
          <span className="h-[120px] sm:h-auto" />
          <Covers covers={[]} count={5} />
        </div>
      ))}
    </div>
  );
}
