"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Button from "@/components/ui/Button";
import Skeleton from "@/components/ui/Skeleton";
import { useCatalogueSearch, type DiscogsResult } from "@/hooks/useCatalogueSearch";
import { albumFromCatalogueTitle, artistFromCatalogueTitle } from "@/lib/artist";
import { genreLabel } from "@/lib/doors";
import { albumKey, keyOf, type StartItem } from "@/lib/starter/plan";
import { unique } from "@/lib/starter/shelf";

/** los resultados de una búsqueda */
const FOUND = 20;
const NONE = new Set<string>();

export const fromCatalogue = (r: DiscogsResult): StartItem => ({
  id: r.id,
  ...(r.isMaster ? { isMaster: true } : {}),
  title: albumFromCatalogueTitle(r.title),
  artist: artistFromCatalogueTitle(r.title) ?? "",
  cover: r.cover_image ?? r.thumb ?? null,
  genre: genreLabel(r.genre?.split(",")[0]) ?? "",
});

/** Buscar un disco cualquiera, y mientras no se busca nada, lo que se ponga dentro. */
export default function Finder({
  hide = NONE,
  row,
  children,
}: {
  /** los que no se ofrecen, por álbum */
  hide?: Set<string>;
  /** cómo se pinta uno encontrado */
  row: (item: StartItem) => React.ReactNode;
  children: React.ReactNode;
}) {
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const { addable, pending, degraded, belowMinimum, searchNow, retry } = useCatalogueSearch({
    query,
    mode: "vinyls",
    localVinilos: [],
    allVinilos: [],
  });
  const asked = query.trim();
  const found = asked
    ? unique(addable.map(fromCatalogue))
        .filter((r) => !hide.has(albumKey(r)))
        .slice(0, FOUND)
    : [];

  return (
    <div className="flex w-full max-w-[26rem] flex-1 flex-col items-center text-left lg:flex-none">
      {/* siempre a mano: al bajar por la lista se queda arriba */}
      <div className="sticky top-[var(--head)] z-10 w-full">
        <span aria-hidden className="veil !-left-3 !-right-3 !-top-28 !bottom-0 !bg-[var(--surface)]" data-edge="top" />
        <label className="relative flex h-14 cursor-text items-center gap-3 border-b border-paper/20 transition-colors duration-base focus-within:border-paper/60">
          <svg
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden
            className="shrink-0 text-content-muted"
          >
            <circle cx="9" cy="9" r="5.5" stroke="currentColor" strokeWidth="1.5" />
            <path d="M13.2 13.2 L17 17" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              list.current?.scrollTo(0, 0);
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              searchNow();
              e.currentTarget.blur();
            }}
            placeholder="Busca un disco o un artista"
            aria-label="Buscar un disco"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            className="h-full min-w-0 flex-1 appearance-none bg-transparent text-[18px] text-paper outline-none placeholder:text-content-muted [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Borrar la búsqueda"
              className="pressable -mr-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-content-secondary hover:text-paper"
            >
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden>
                <path d="M5 5 L15 15 M15 5 L5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </label>
      </div>

      {/* en el teléfono baja la página; con más sitio, solo la lista, y el paso entero queda centrado */}
      <motion.div key={asked ? "found" : "offer"} ref={list} layoutScroll className="record-list w-full">
        {asked ? (
          <div className="w-full pt-2">
            {found.length > 0 ? (
              <Rows items={found} keyOf={keyOf}>
                {row}
              </Rows>
            ) : pending || belowMinimum ? (
              <div aria-hidden>
                {Array.from({ length: 5 }, (_, i) => (
                  <div key={i} className="flex h-16 items-center gap-3">
                    <Skeleton className="h-12 w-12 rounded-[3px]" />
                    <Skeleton className="h-3 w-40 rounded-full" />
                  </div>
                ))}
              </div>
            ) : (
              <div role="status" className="py-8 text-center text-sub text-content-muted">
                <p>{degraded ? "El catálogo no contesta ahora mismo." : `No encontramos «${asked}» en vinilo.`}</p>
                {degraded && (
                  <Button className="mt-4" onClick={retry}>
                    Reintentar
                  </Button>
                )}
              </div>
            )}
          </div>
        ) : (
          children
        )}
      </motion.div>
    </div>
  );
}

export const Label = ({ children }: { children: React.ReactNode }) => (
  <p className="w-full pb-1 pt-6 text-caption text-content-muted">{children}</p>
);

/** Discos en fila: los nuevos entran, y los demás les hacen sitio. */
export function Rows<T>({
  items,
  keyOf,
  children,
}: {
  items: T[];
  keyOf: (i: T) => string;
  children: (i: T) => React.ReactNode;
}) {
  const still = useReducedMotion();
  return (
    <ul className="w-full">
      <AnimatePresence initial={false}>
        {items.map((r) => (
          <motion.li
            key={keyOf(r)}
            layout={still ? false : "position"}
            initial={{ opacity: 0, y: still ? 0 : -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          >
            {children(r)}
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
