"use client";

import { useEffect, useMemo, useState } from "react";
import { stepsIn } from "@/lib/steps";
import { Cover } from "@/components/ui/Avatar";
import Skeleton, { Hold, SkeletonLine } from "@/components/ui/Skeleton";
import CatalogueSheet, { type CatalogueItem } from "@/components/CatalogueSheet";
import Rail from "@/components/ui/Rail";
import { albumFromCatalogueTitle, artistFromCatalogueTitle } from "@/lib/artist";
import { genreLabel } from "@/lib/doors";
import type { Vinyl } from "@/lib/types";

export type WantedRow = CatalogueItem & { want: number; have: number };

/** Guardar desde cualquiera de las filas del catálogo: las mismas puertas. */
export type Saving = {
  ownedIds: Set<number>;
  targetName: string;
  onSave: (row: WantedRow) => unknown;
  /** el disco ya es tuyo: quien tenga la pantalla del disco se lo queda */
  onSaved?: (vinyl: Vinyl) => void;
  savingId: number | null;
  savedIds: Set<number>;
};

const SHOWN = 12;
/** los que más gente colecciona; el tuyo se pone delante */
const GENRES = ["Rock", "Electronic", "Hip Hop", "Jazz", "Funk / Soul", "Pop", "Latin", "Reggae"];
/** lo ya leído en esta visita, por género: volver a uno, o a Explorar, no lo pide otra vez. Es del catálogo, igual para todo el mundo */
const read = new Map<string, WantedRow[]>();

/**
 * Los vinilos más buscados del mundo, con su puesto.
 *
 * El catálogo apunta cuántos coleccionistas quieren cada disco: es lo más
 * parecido a una lista de éxitos que tiene este mundo. Eran dos carriles
 * iguales, el del año y el de tu género; ahora es una lista numerada, los doce
 * a la vez, y el género lo elige quien mira.
 *
 * Los que ya tienes no se quitan: sin ellos el puesto mentiría. Se marcan.
 */
export default function MostWanted({
  yours,
  onRows,
  ownedIds,
  targetName,
  onSave,
  onSaved,
  savingId,
  savedIds,
}: Saving & {
  /** el género que más hay en tu estantería */
  yours?: string | null;
  /** cuántos discos ha enseñado al contestar (Explorar sabe así qué cargó) */
  onRows?: (count: number) => void;
}) {
  const [genre, setGenre] = useState<string | null>(null);
  const [rows, setRows] = useState<WantedRow[] | null>(read.get("") ?? null);
  const [waiting, setWaiting] = useState(rows === null);
  const [looking, setLooking] = useState<WantedRow | null>(null);

  useEffect(() => {
    const key = genre ?? "";
    const known = read.get(key);
    if (known) {
      setRows(known);
      if (!genre) onRows?.(known.length);
      setWaiting(false);
      return;
    }
    let alive = true;
    setWaiting(true);
    const settle = (next: WantedRow[]) => {
      if (!alive) return;
      if (next.length) read.set(key, next);
      setRows(next);
      setWaiting(false);
      if (!genre) onRows?.(next.length);
    };
    fetch(`/api/discogs/trending${genre ? `?genre=${encodeURIComponent(genre)}` : ""}`)
      .then((r) => r.json())
      .then((d) => settle((d.results ?? []).slice(0, SHOWN)))
      .catch(() => settle([]));
    return () => {
      alive = false;
    };
    // `onRows` nace en cada render del padre
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [genre]);

  const chips = useMemo(() => {
    const first = yours ? [yours] : [];
    return [null, ...first, ...GENRES.filter((g) => g !== yours)];
  }, [yours]);

  const has = (r: WantedRow) => ownedIds.has(r.id) || savedIds.has(r.id);
  const wantedBy = (r: WantedRow) => (has(r) ? "Lo tienes" : `${r.want.toLocaleString("es-ES")} lo quieren`);

  return (
    <Hold empty={genre === null && rows !== null && rows.length === 0} className="mt-12">
      <section aria-labelledby="buscados">
        <h2 id="buscados" className="text-heading font-medium leading-tight text-paper">
          Los vinilos más buscados
        </h2>
        <p className="mt-1.5 text-sub text-content-muted">
          Cuántos coleccionistas de todo el mundo quieren cada uno.
        </p>

        <Rail label="Géneros" arrowTop="50%" className="mt-4 flex gap-2">
          {chips.map((g) => {
            const on = g === genre;
            return (
              <li key={g ?? "año"} className="shrink-0">
                <button
                  onClick={() => setGenre(g)}
                  aria-pressed={on}
                  className={`pressable hit h-9 rounded-full px-4 text-sub transition-colors duration-fast ${
                    on ? "bg-paper font-medium text-ink" : "bg-fill-subtle text-content-secondary hover:bg-fill hover:text-paper"
                  }`}
                >
                  {g ? genreLabel(g) : "De este año"}
                </button>
              </li>
            );
          })}
        </Rail>

        {rows !== null && rows.length === 0 && !waiting ? (
          <p className="mt-4 rounded-lg bg-fill-subtle px-6 py-8 text-sub text-content-muted">
            Ahora mismo no podemos enseñar esta lista. Prueba con otro género.
          </p>
        ) : (
          <Rail
            label="Discos"
            arrowTop="50%"
            className={`wanted-list mt-3 transition-opacity duration-fast ${waiting && rows ? "opacity-40" : ""}`}
          >
            {rows === null || rows.length === 0
              ? Array.from({ length: SHOWN }).map((_, i) => (
                  <li key={i} className="flex items-center gap-4 border-b border-line py-2.5">
                    <span className="w-6 shrink-0" />
                    <Skeleton className="h-14 w-14 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <SkeletonLine className="text-sub" w={i % 2 ? "58%" : "72%"} />
                      <SkeletonLine className="mt-0.5 text-caption" w="44%" />
                    </span>
                  </li>
                ))
              : rows.map((r, i) => (
                  <li key={r.id} className="min-w-0 snap-start border-b border-line">
                    <button
                      onClick={() => setLooking(r)}
                      className="pressable flex w-full items-center gap-4 py-2.5 text-left transition-colors hover:bg-fill-subtle"
                    >
                      <span className="w-6 shrink-0 text-right text-body tabular-nums text-content-muted">
                        {i + 1}
                      </span>
                      <span className="w-14 shrink-0">
                        <Cover src={r.thumb ?? r.cover_image ?? null} className="w-full rounded-[3px]" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sub font-medium text-paper">
                          {albumFromCatalogueTitle(r.title)}
                        </span>
                        <span className="mt-0.5 flex min-w-0 text-caption text-content-secondary">
                          <span className="truncate">{artistFromCatalogueTitle(r.title)}</span>
                          {/* en el teléfono, aquí: a la derecha se comía el título */}
                          <span className="shrink-0 text-content-muted sm:hidden">&nbsp;· {wantedBy(r)}</span>
                        </span>
                      </span>
                      <span className="hidden shrink-0 pr-1 text-right text-caption tabular-nums text-content-muted sm:block">
                        {wantedBy(r)}
                      </span>
                    </button>
                  </li>
                ))}
          </Rail>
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
      </section>
    </Hold>
  );
}
