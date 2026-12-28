"use client";

import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Button from "@/components/ui/Button";
import Segmented from "@/components/ui/Segmented";
import Skeleton from "@/components/ui/Skeleton";
import PickTile from "@/components/record/PickTile";
import { GLASS } from "./Entry";
import { useCatalogueSearch, type DiscogsResult } from "@/hooks/useCatalogueSearch";
import { albumFromCatalogueTitle, artistFromCatalogueTitle, artistSlug, isNobody } from "@/lib/artist";
import { genreLabel } from "@/lib/doors";
import { haptic } from "@/lib/platform";
import { albumKey, keyOf, type Shelf, type StartItem } from "@/lib/starter/plan";
import { moreOf, unique, withMore } from "@/lib/starter/shelf";
import { recordsFor } from "@/lib/starter/tastes";

const GRID = "grid w-full grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 sm:gap-x-4";
/** los que se ven de entrada, y los que se suman cada vez */
const PAGE = 24;

const fromCatalogue = (r: DiscogsResult): StartItem => ({
  id: r.id,
  ...(r.isMaster ? { isMaster: true } : {}),
  title: albumFromCatalogueTitle(r.title),
  artist: artistFromCatalogueTitle(r.title) ?? "",
  cover: r.cover_image ?? r.thumb ?? null,
  genre: genreLabel(r.genre?.split(",")[0]) ?? "",
});

/**
 * ¿Qué discos tienes?: se buscan, o se tocan los que se reconocen.
 *
 * Nadie acierta tu colección de uno en uno, así que lo primero es el buscador.
 * Debajo, muchas portadas a la vez; al tocar una salen al lado más de ese
 * artista, y así las propuestas se van pareciendo a lo que hay en casa.
 */
export default function RecordStep({
  tastes,
  own,
  wish,
  onChange,
  hide,
}: {
  tastes: string[];
  own: StartItem[];
  wish: StartItem[];
  onChange: (c: { own: StartItem[]; wish: StartItem[] }) => void;
  /** los que ya estaban en la colección: no se vuelven a ofrecer */
  hide: Set<string>;
}) {
  const still = useReducedMotion();
  const [query, setQuery] = useState("");
  /** qué quiere decir tocar un disco */
  const [shelf, setShelf] = useState<Shelf>("own");
  const [order, setOrder] = useState(() => {
    const offered = recordsFor(tastes);
    const known = new Set(offered.map(keyOf));
    // lo elegido que no es de los propuestos, delante: al volver sigue ahí
    return unique([...[...own, ...wish].filter((r) => !known.has(keyOf(r))), ...offered]);
  });
  const [limit, setLimit] = useState(PAGE);

  const shelfOf = useMemo(() => {
    const m = new Map<string, Shelf>();
    for (const r of wish) m.set(keyOf(r), "wish");
    for (const r of own) m.set(keyOf(r), "own");
    return m;
  }, [own, wish]);

  const { addable, pending, degraded, belowMinimum, searchNow, retry } = useCatalogueSearch({
    query,
    mode: "vinyls",
    localVinilos: [],
    allVinilos: [],
  });
  const asked = query.trim();
  const found = asked ? unique(addable.map(fromCatalogue)).filter((r) => !hide.has(albumKey(r))).slice(0, PAGE) : [];
  const offered = order.filter((r) => !hide.has(albumKey(r)));

  /* Una vez por artista. Si el catálogo no contesta no se dice nada: es un
     detalle de más, y lo que se ha tocado ya está puesto. */
  const askedFor = useRef(new Set<string>());
  const bringMore = async (item: StartItem) => {
    const slug = artistSlug(item.artist);
    if (!slug || isNobody(item.artist) || askedFor.current.has(slug)) return;
    askedFor.current.add(slug);
    try {
      const r = await fetch(`/api/discogs/search?artist=${encodeURIComponent(item.artist)}`);
      if (!r.ok) throw new Error(String(r.status));
      const { results } = (await r.json()) as { results?: DiscogsResult[] };
      const rows = (results ?? []).map((x) => ({ ...fromCatalogue(x), format: x.format }));
      setOrder((all) => withMore(all, item, moreOf(item.artist, rows, all)));
    } catch {
      askedFor.current.delete(slug);
    }
  };

  const toggle = (item: StartItem) => {
    const key = keyOf(item);
    const off = shelfOf.get(key) === shelf;
    const without = (list: StartItem[]) => list.filter((x) => keyOf(x) !== key);
    haptic("tick");
    onChange({
      own: shelf === "own" && !off ? [...without(own), item] : without(own),
      wish: shelf === "wish" && !off ? [...without(wish), item] : without(wish),
    });
    if (off) return;
    if (asked) setOrder((all) => unique([item, ...all]));
    void bringMore(item);
  };

  const tile = (r: StartItem, i: number) => {
    const at = shelfOf.get(keyOf(r));
    return (
      <PickTile
        cover={r.cover}
        title={r.title}
        artist={r.artist}
        mark={at === "own" ? true : at === "wish" ? "wish" : null}
        eager={i < 12}
        onToggle={() => toggle(r)}
      />
    );
  };

  return (
    <div className="flex w-full max-w-xl flex-1 flex-col items-center lg:flex-none">
      {/* siempre a mano: al bajar por las portadas se queda arriba */}
      <div className="sticky top-[var(--head)] z-10 flex w-full flex-col items-center gap-3 pb-5 pt-2">
        <span aria-hidden className="veil -left-6 -right-6 !-top-16 !bottom-[-10px]" data-edge="top" />
        <label
          className={`relative flex h-12 w-full max-w-[26rem] cursor-text items-center gap-3 rounded-full pl-4 pr-1 transition-[background-color,box-shadow] duration-base ease-out focus-within:bg-paper/[0.11] focus-within:ring-paper/25 hover:bg-paper/[0.1] ${GLASS}`}
        >
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden className="shrink-0 text-content-muted">
            <circle cx="9" cy="9" r="5.5" stroke="currentColor" strokeWidth="1.6" />
            <path d="M13.2 13.2 L17 17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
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
            placeholder="Busca un disco o un artista"
            aria-label="Buscar un disco"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            className="h-full min-w-0 flex-1 appearance-none bg-transparent text-body text-paper outline-none placeholder:text-content-muted [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Borrar la búsqueda"
              className="pressable flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-content-secondary hover:text-paper"
            >
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden>
                <path d="M5 5 L15 15 M15 5 L5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </label>
        <Segmented
          size="sm"
          className="ring-1 ring-inset ring-paper/[0.07]"
          value={shelf}
          onChange={setShelf}
          segments={[
            { value: "own", label: "Los tengo" },
            { value: "wish", label: "Los quiero" },
          ]}
        />
      </div>

      {asked ? (
        found.length > 0 ? (
          <ul className={GRID}>
            {found.map((r, i) => (
              <li key={keyOf(r)}>{tile(r, i)}</li>
            ))}
          </ul>
        ) : pending || belowMinimum ? (
          <div aria-hidden className={GRID}>
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="aspect-square w-full rounded-[3px]" />
            ))}
          </div>
        ) : (
          <div role="status" className="py-8 text-sub text-content-muted">
            <p>{degraded ? "El catálogo no contesta ahora mismo." : `No encontramos «${asked}» en vinilo.`}</p>
            {degraded && (
              <Button className="mt-4" onClick={retry}>
                Reintentar
              </Button>
            )}
          </div>
        )
      ) : (
        <>
          <ul className={GRID}>
            <AnimatePresence initial={false}>
              {offered.slice(0, limit).map((r, i) => (
                <motion.li
                  key={keyOf(r)}
                  layout={still ? false : "position"}
                  initial={{ opacity: 0, scale: still ? 1 : 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ type: "spring", duration: 0.5, bounce: 0.12 }}
                >
                  {tile(r, i)}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {offered.length > limit && (
            <Button className="mt-8" onClick={() => setLimit((n) => n + PAGE)}>
              Ver más
            </Button>
          )}
        </>
      )}
    </div>
  );
}
