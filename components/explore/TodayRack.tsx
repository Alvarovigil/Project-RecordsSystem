"use client";

import { useEffect, useState } from "react";
import Button from "@/components/ui/Button";
import RetryImg from "@/components/ui/RetryImg";
import Skeleton, { SkeletonLine } from "@/components/ui/Skeleton";
import { useRepository } from "@/hooks/useRepository";
import { coverFor } from "@/lib/cover";
import type { ListWithRecord } from "@/lib/data/types";
import type { Vinyl } from "@/lib/types";

const SLEEVES = 6;

/**
 * El rack de hoy: lo primero que se ve en Explorar.
 *
 * Todo eran carriles iguales, uno detrás de otro, y ninguno decía por dónde
 * empezar. Este es uno solo, en grande, con sus discos a la vista: se toca una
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
  const [records, setRecords] = useState<Vinyl[] | null>(null);
  const id = list?.id;

  useEffect(() => {
    if (!id) return;
    let alive = true;
    repo
      .releasesOfList(id)
      .then((rs) => {
        if (!alive) return;
        const shown = rs.filter((v) => coverFor(v)).slice(0, SLEEVES);
        if (shown.length === 0) return onFail();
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

  const href = `/u/${list.owner.username}/${list.slug}`;
  return (
    <section aria-label="El rack de hoy" className="today-rack">
      <div aria-hidden className="person-ground left-1/2 w-screen -translate-x-1/2">
        <RetryImg src={coverFor(records[0])} alt="" className="h-full w-full scale-125 object-cover blur-3xl" />
      </div>
      <ul className="today-sleeves" style={{ "--n": records.length } as React.CSSProperties}>
        {records.map((v, i) => (
          <li key={v.id} style={{ zIndex: records.length - i, animationDelay: `${i * 40}ms` }}>
            <button
              onClick={() => onOpen(v, records)}
              aria-label={`${v.title}, de ${v.artist}`}
              title={`${v.title} · ${v.artist}`}
              className="today-sleeve block w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-focus"
            >
              <RetryImg src={coverFor(v)} alt="" className="aspect-square w-full rounded-[3px] object-cover" />
            </button>
          </li>
        ))}
      </ul>
      <div className="today-text">
        <p className="text-sub text-content-secondary">El rack de hoy</p>
        <h2 className="mt-2 line-clamp-2 text-balance text-title font-medium text-paper md:text-display">
          {list.title}
        </h2>
        <p className="mt-2 truncate text-sub text-content-secondary">
          {list.owner.displayName} · {list.itemCount} discos
        </p>
        <Button variant="primary" href={href} className="mt-5">
          Abrir el rack
        </Button>
      </div>
    </section>
  );
}

/** El mismo sitio, mientras llega. Lo pinta también el servidor. */
export function TodayRackShape() {
  return (
    <div aria-hidden className="today-rack">
      <ul className="today-sleeves" style={{ "--n": SLEEVES } as React.CSSProperties}>
        {Array.from({ length: SLEEVES }).map((_, i) => (
          <li key={i} style={{ zIndex: SLEEVES - i }}>
            <Skeleton className="aspect-square w-full ring-1 ring-ink" />
          </li>
        ))}
      </ul>
      <div className="today-text">
        <SkeletonLine className="text-sub" w="6rem" />
        <SkeletonLine className="mt-2 text-title md:text-display" w="15rem" />
        <SkeletonLine className="mt-2 text-sub" w="9rem" />
        <Skeleton className="mt-5 h-11 w-32" radius="var(--r-full)" />
      </div>
    </div>
  );
}
