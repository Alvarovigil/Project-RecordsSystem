"use client";

import { useMemo, useState } from "react";
import PickTile from "@/components/record/PickTile";
import Button from "@/components/ui/Button";
import Skeleton from "@/components/ui/Skeleton";
import { useCatalogueSearch, type DiscogsResult } from "@/hooks/useCatalogueSearch";
import { albumFromCatalogueTitle, artistFromCatalogueTitle } from "@/lib/artist";
import { genreLabel } from "@/lib/doors";
import { haptic } from "@/lib/platform";
import { albumKey, keyOf, type StartItem } from "@/lib/starter/plan";
import { recordsFor } from "@/lib/starter/tastes";

const GRID = "grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4 lg:grid-cols-5";

const fromCatalogue = (r: DiscogsResult): StartItem => ({
  id: r.id,
  ...(r.isMaster ? { isMaster: true } : {}),
  title: albumFromCatalogueTitle(r.title),
  artist: artistFromCatalogueTitle(r.title) ?? "",
  cover: r.cover_image ?? r.thumb ?? null,
  genre: genreLabel(r.genre?.split(",")[0]) ?? "",
});

/**
 * Discos para marcar de un toque: primero los que has elegido buscando, luego
 * los de lo que escuchas. Arriba, el buscador, para el que no está.
 */
export default function RecordStep({
  tastes,
  chosen,
  onChange,
  hide,
}: {
  tastes: string[];
  chosen: StartItem[];
  onChange: (items: StartItem[]) => void;
  /** los que ya se tienen: no se vuelven a ofrecer */
  hide: Set<string>;
}) {
  const [query, setQuery] = useState("");
  const { addable: results, pending, degraded, belowMinimum, searchNow, retry } = useCatalogueSearch({
    query,
    mode: "vinyls",
    localVinilos: [],
    allVinilos: [],
  });
  const searching = query.trim().length > 0;

  const offered = useMemo(
    () => recordsFor(tastes).filter((r) => !hide.has(albumKey(r))),
    [tastes, hide],
  );
  /* los buscados se quedan delante aunque se desmarquen: si no, desaparecen
     justo debajo del dedo */
  const [found, setFound] = useState<StartItem[]>(() => {
    const ids = new Set(offered.map(keyOf));
    return chosen.filter((c) => !ids.has(keyOf(c)));
  });
  const has = new Set(chosen.map(keyOf));

  const toggle = (item: StartItem) => {
    haptic("tick");
    const key = keyOf(item);
    if (has.has(key)) return onChange(chosen.filter((c) => keyOf(c) !== key));
    onChange([...chosen, item]);
    if (searching && !offered.some((o) => keyOf(o) === key))
      setFound((f) => (f.some((x) => keyOf(x) === key) ? f : [item, ...f]));
  };

  const rows = searching
    ? results.slice(0, 24).map(fromCatalogue).filter((r) => !hide.has(albumKey(r)))
    : [...found, ...offered];

  return (
    <>
      <div className="relative">
        <svg
          width="17"
          height="17"
          viewBox="0 0 18 18"
          fill="none"
          aria-hidden
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-content-muted"
        >
          <circle cx="8" cy="8" r="5.2" stroke="currentColor" strokeWidth="1.5" />
          <path d="M12 12 L15.6 15.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            searchNow();
            e.currentTarget.blur();
          }}
          placeholder="Busca otro disco"
          aria-label="Buscar un disco"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          className="h-12 w-full appearance-none rounded-full bg-fill-subtle pl-11 pr-12 text-body text-paper outline-none transition-colors placeholder:text-content-faint focus:bg-fill [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Borrar la búsqueda"
            className="pressable absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-content-muted hover:text-paper"
          >
            <svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden>
              <path d="M2.5 2.5 L11.5 11.5 M11.5 2.5 L2.5 11.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>

      {searching && rows.length === 0 ? (
        pending || belowMinimum ? (
          <div aria-hidden className={`mt-5 ${GRID}`}>
            {Array.from({ length: 9 }, (_, i) => (
              <Skeleton key={i} className="aspect-square w-full rounded-[3px]" />
            ))}
          </div>
        ) : (
          <div role="status" className="mt-10 text-center text-sub text-content-muted">
            <p>{degraded ? "El catálogo no contesta ahora mismo." : `No encontramos «${query.trim()}» en vinilo.`}</p>
            {degraded && (
              <Button className="mt-4" onClick={retry}>
                Reintentar
              </Button>
            )}
          </div>
        )
      ) : (
        <ul className={`mt-5 ${GRID}`}>
          {rows.map((r, i) => (
            <li key={keyOf(r)}>
              <PickTile
                cover={r.cover}
                title={r.title}
                artist={r.artist}
                mark={has.has(keyOf(r)) ? true : null}
                eager={i < 12}
                onToggle={() => toggle(r)}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
