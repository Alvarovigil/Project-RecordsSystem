"use client";

import { useEffect, useState } from "react";
import { Section } from "@/components/app/AppShell";
import CatalogueSheet from "@/components/CatalogueSheet";
import { FRAME, FRAME_TEXT, FRAME_TITLE } from "@/components/community/frame";
import { Cover } from "@/components/ui/Avatar";
import Rail from "@/components/ui/Rail";
import Skeleton, { Hold, SkeletonLine } from "@/components/ui/Skeleton";
import { albumFromCatalogueTitle, artistFromCatalogueTitle } from "@/lib/artist";
import { stepsIn } from "@/lib/steps";
import { useRepository } from "@/hooks/useRepository";
import { known, learn } from "@/lib/data/known";
import type { Saving, WantedRow } from "./MostWanted";

const SHOWN = 12;
const FRAMED = "w-[calc((100%-1rem)/3)] sm:w-[calc((100%-3.75rem)/4)]";

/**
 * Unos discos del catálogo con un motivo para mirarlos.
 *
 * Con poca gente dentro, lo que hay en los racks se acaba pronto; el catálogo
 * no. Pero una fila sin motivo es un escaparate, así que cada una dice por qué
 * está ahí (lib/catalogue-picks). La del día va en el marco de los perfiles.
 */
export default function CataloguePick({
  query,
  eyebrow,
  title,
  note,
  caption,
  framed = false,
  choose,
  ownedIds,
  targetName,
  onSave,
  onSaved,
  savingId,
  savedIds,
}: Saving & {
  /** lo que se le pide a /api/discogs/trending */
  query: string;
  eyebrow?: string;
  title: string;
  note: string;
  /** la tercera línea de cada disco, si tiene algo que contar */
  caption?: (row: WantedRow) => string;
  framed?: boolean;
  /** cuáles de los que contesta el catálogo; sin esto, los primeros */
  choose?: (rows: WantedRow[]) => WantedRow[];
}) {
  const repo = useRepository();
  const place = `/explorar/${query.replace(/[?#]/g, "")}`;
  const [rows, setRows] = useState<WantedRow[] | null>((known(repo, place).rows as WantedRow[] | undefined) ?? null);
  const [looking, setLooking] = useState<WantedRow | null>(null);

  useEffect(() => {
    // lo elegido para hoy no cambia: al volver no se le pide otra vez al catálogo
    if (known(repo, place).rows) return;
    let alive = true;
    fetch(`/api/discogs/trending?${query}`)
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        const next: WantedRow[] = (choose?.(d.results ?? []) ?? d.results ?? []).slice(0, SHOWN);
        if (Array.isArray(d.results)) learn(repo, place, { rows: next });
        setRows(next);
      })
      .catch(() => alive && setRows((was) => was ?? []));
    return () => {
      alive = false;
    };
    // `choose` nace en cada render del padre, y guardar un disco no cambia la fila
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const has = (r: WantedRow) => ownedIds.has(r.id) || savedIds.has(r.id);
  const width = framed ? FRAMED : "w-rail-cover";

  const rail = (
    <Rail
      label={title}
      arrowTop={framed ? "calc((100% - 2.9rem) / 2)" : "calc(var(--rail-cover) / 2)"}
      className={framed ? "flex gap-2 sm:gap-5" : "mt-4 flex gap-3.5 pb-2"}
    >
      {rows === null
        ? Array.from({ length: 8 }).map((_, i) => (
            <li key={i} className={`${width} shrink-0`}>
              <TileShape lines={caption ? 2 : 0} />
            </li>
          ))
        : rows.map((r) => (
            <li key={r.id} className={`${width} shrink-0 snap-start`}>
              <button onClick={() => setLooking(r)} className="pressable block w-full text-left">
                <Cover src={r.cover_image ?? r.thumb ?? null} className="w-full rounded-[3px]" />
                <span className="mt-2.5 block truncate text-sub font-medium text-paper">
                  {albumFromCatalogueTitle(r.title)}
                </span>
                <span className="block truncate text-caption text-content-secondary">
                  {artistFromCatalogueTitle(r.title)}
                </span>
                {caption && (
                  <span className="mt-1 block min-h-[2lh] whitespace-pre-line text-caption tabular-nums text-content-muted">
                    {has(r) ? "Lo tienes" : caption(r)}
                  </span>
                )}
              </button>
            </li>
          ))}
    </Rail>
  );

  return (
    <Hold empty={rows !== null && rows.length === 0} className="mt-12">
      {framed ? (
        <section className={FRAME}>
          <div className={FRAME_TEXT}>
            {eyebrow && <p className="mb-1.5 text-sub text-content-secondary">{eyebrow}</p>}
            <h2 className={FRAME_TITLE}>{title}</h2>
            <p className="mt-1.5 text-balance text-sub text-content-secondary">{note}</p>
          </div>
          <div className="rail-framed min-w-0 sm:col-span-3">{rail}</div>
        </section>
      ) : (
        <Section title={title} note={note}>
          {rail}
        </Section>
      )}

      <CatalogueSheet
        item={looking}
        steps={stepsIn(rows, looking?.id, setLooking)}
        onClose={() => setLooking(null)}
        targetName={targetName}
        saved={Boolean(looking && has(looking))}
        busy={savingId === looking?.id}
        onSave={() => (looking ? onSave(looking) : null)}
        onSaved={onSaved}
      />
    </Hold>
  );
}

function TileShape({ lines }: { lines: number }) {
  return (
    <>
      <Skeleton className="aspect-square w-full" />
      <SkeletonLine className="mt-2.5 text-sub" w="78%" />
      <SkeletonLine className="text-caption" w="52%" />
      {Array.from({ length: lines }).map((_, i) => (
        <SkeletonLine key={i} className={`text-caption ${i === 0 ? "mt-1" : ""}`} w={i ? "40%" : "84%"} />
      ))}
    </>
  );
}

/** El marco mientras llega: el servidor no sabe qué día es para quien mira. */
export function PickFrameShape() {
  return (
    <div aria-hidden className={FRAME}>
      <div className={FRAME_TEXT}>
        <SkeletonLine className="mb-1.5 text-sub" w="7rem" />
        <SkeletonLine className="text-heading" w="9rem" />
        <SkeletonLine className="mt-1.5 text-sub" w="11rem" />
      </div>
      <div className="rail-framed min-w-0 sm:col-span-3">
        <ul className="rail rail-page flex gap-2 overflow-hidden sm:gap-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <li key={i} className={`${FRAMED} shrink-0`}>
              <TileShape lines={0} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
