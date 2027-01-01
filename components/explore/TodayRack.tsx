"use client";

import { useEffect, useState } from "react";
import Button from "@/components/ui/Button";
import RetryImg from "@/components/ui/RetryImg";
import Skeleton, { SkeletonLine } from "@/components/ui/Skeleton";
import { useRepository } from "@/hooks/useRepository";
import { known, learn } from "@/lib/data/known";
import { FRAME, FRAME_TEXT, FRAME_TITLE } from "@/components/community/frame";
import { coverFor } from "@/lib/cover";
import type { ListWithRecord } from "@/lib/data/types";
import type { Vinyl } from "@/lib/types";

const SLEEVES = 6;

const sleevesOf = (all?: Vinyl[]) => {
  const shown = (all ?? []).filter((v) => coverFor(v)).slice(0, SLEEVES);
  return shown.length ? shown : null;
};

/**
 * El rack de hoy: lo primero que se ve en Explorar.
 *
 * Todo eran carriles iguales, uno detrás de otro, y ninguno decía por dónde
 * empezar. Este es uno solo, en el mismo marco que los del perfil, en grande, con sus discos a la vista: se toca una
 * portada y se abre ese disco, o se entra al rack entero. Cambia cada día
 * (lib/today-rack), que es la razón para volver.
 */
export default function TodayRack({
  list,
  onOpen,
  onFail,
}: {
  /** null mientras no se sabe cuál es */
  list: ListWithRecord | null;
  onOpen: (vinyl: Vinyl, all: Vinyl[]) => void;
  /** no hay portadas que enseñar: quien lo envuelve lo cierra */
  onFail: () => void;
}) {
  const repo = useRepository();
  const href = list ? `/u/${list.owner.username}/${list.slug}` : "";
  const [records, setRecords] = useState<Vinyl[] | null>(() => sleevesOf(known(repo, href).items));
  const id = list?.id;

  useEffect(() => {
    if (!id) return;
    let alive = true;
    repo
      .releasesOfList(id)
      .then((rs) => {
        if (!alive) return;
        const shown = sleevesOf(rs);
        if (!shown) return onFail();
        // abrir el rack ya no tiene que esperar por sus discos
        learn(repo, href, { list: list ?? undefined, items: rs });
        setRecords(shown);
      })
      .catch(() => alive && onFail());
    return () => {
      alive = false;
    };
    // `onFail` nace en cada render del padre; solo cuenta qué rack es
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, id]);

  if (!list || !records) return <TodayRackShape />;

  return (
    <section aria-label="El rack de hoy" className={FRAME}>
      <div className={FRAME_TEXT}>
        <p className="text-sub text-content-secondary">El rack de hoy</p>
        <h2 className={`${FRAME_TITLE} mt-1.5 line-clamp-3`}>{list.title}</h2>
        <p className="mt-1.5 max-w-full truncate text-sub text-content-secondary">
          {list.owner.displayName} · {list.itemCount} discos
        </p>
        <Button variant="primary" href={href} className="mt-5">
          Abrir el rack
        </Button>
      </div>
      <ul className="today-sleeves sm:col-span-3" style={{ "--n": records.length } as React.CSSProperties}>
        {records.map((v, i) => (
          <li key={v.id} style={{ zIndex: records.length - i, animationDelay: `${i * 40}ms` }}>
            <button
              onClick={() => onOpen(v, records)}
              aria-label={`${v.title}, de ${v.artist}`}
              className="today-sleeve block w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-focus"
            >
              <RetryImg src={coverFor(v)} alt="" className="aspect-square w-full rounded-[3px] object-cover" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** El mismo sitio, mientras llega. Lo pinta también el servidor. */
export function TodayRackShape() {
  return (
    <div aria-hidden className={FRAME}>
      <div className={FRAME_TEXT}>
        <SkeletonLine className="text-sub" w="6rem" />
        <SkeletonLine className="mt-1.5 text-heading" w="12rem" />
        <SkeletonLine className="mt-1.5 text-sub" w="9rem" />
        <Skeleton className="mt-5 h-11 w-32" radius="var(--r-full)" />
      </div>
      <ul className="today-sleeves sm:col-span-3" style={{ "--n": SLEEVES } as React.CSSProperties}>
        {Array.from({ length: SLEEVES }).map((_, i) => (
          <li key={i} style={{ zIndex: SLEEVES - i }}>
            <Skeleton className="aspect-square w-full ring-1 ring-ink" />
          </li>
        ))}
      </ul>
    </div>
  );
}
