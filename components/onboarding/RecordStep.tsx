"use client";

import { useMemo, useState } from "react";
import RetryImg from "@/components/ui/RetryImg";
import Button from "@/components/ui/Button";
import Skeleton from "@/components/ui/Skeleton";
import { useCatalogueSearch, type DiscogsResult } from "@/hooks/useCatalogueSearch";
import { albumFromCatalogueTitle, artistFromCatalogueTitle } from "@/lib/artist";
import { genreLabel } from "@/lib/doors";
import { haptic } from "@/lib/platform";
import { albumKey, keyOf, type StartItem } from "@/lib/starter/plan";
import { recordsFor } from "@/lib/starter/tastes";
import RecordDeck, { type Answer } from "./RecordDeck";

const GRID = "mx-auto grid w-full max-w-md grid-cols-3 gap-3";

const fromCatalogue = (r: DiscogsResult): StartItem => ({
  id: r.id,
  ...(r.isMaster ? { isMaster: true } : {}),
  title: albumFromCatalogueTitle(r.title),
  artist: artistFromCatalogueTitle(r.title) ?? "",
  cover: r.cover_image ?? r.thumb ?? null,
  genre: genreLabel(r.genre?.split(",")[0]) ?? "",
});

type Chosen = { own: StartItem[]; wish: StartItem[] };

/**
 * ¿Lo tienes?: los discos de lo que escuchas, de uno en uno.
 *
 * Buscar uno, o tocar uno ya elegido, lo pone delante del montón, y se
 * contesta igual que los demás: hay una sola manera de decir que se tiene.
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
  onChange: (c: Chosen) => void;
  /** los que ya estaban en la colección: no se vuelven a ofrecer */
  hide: Set<string>;
}) {
  const [view, setView] = useState<"deck" | "search" | "chosen">("deck");
  const [front, setFront] = useState<StartItem[]>([]);
  const [past, setPast] = useState<StartItem[]>([]);

  const offered = useMemo(() => recordsFor(tastes).filter((r) => !hide.has(albumKey(r))), [tastes, hide]);
  const chosen = useMemo(() => [...own, ...wish], [own, wish]);
  const cards = useMemo(() => {
    const gone = new Set([...past, ...chosen].map(keyOf));
    const first = new Set(front.map(keyOf));
    return [...front, ...offered.filter((r) => !gone.has(keyOf(r)) && !first.has(keyOf(r)))];
  }, [front, past, chosen, offered]);

  const without = (list: StartItem[], item: StartItem) => list.filter((x) => keyOf(x) !== keyOf(item));
  const answer = (item: StartItem, a: Answer) => {
    setFront((f) => without(f, item));
    setPast((p) => [...without(p, item), item]);
    if (a === "own") onChange({ own: [...without(own, item), item], wish: without(wish, item) });
    if (a === "wish") onChange({ own: without(own, item), wish: [...without(wish, item), item] });
  };
  /** otra vez delante, sin respuesta: es deshacer, cambiar de idea y buscar */
  const bring = (item: StartItem) => {
    haptic("tick");
    setPast((p) => without(p, item));
    setFront((f) => [item, ...without(f, item)]);
    if (chosen.some((c) => keyOf(c) === keyOf(item))) onChange({ own: without(own, item), wish: without(wish, item) });
    setView("deck");
  };

  if (view === "search") return <Search hide={hide} onPick={bring} onClose={() => setView("deck")} />;
  if (view === "chosen")
    return (
      <div className="flex w-full flex-1 flex-col items-center">
        <Button variant="ghost" onClick={() => setView("deck")}>Volver</Button>
        {([["Los tienes", own], ["Los quieres", wish]] as const).map(
          ([label, list]) =>
            list.length > 0 && (
              <section key={label} className="mt-8 w-full">
                <h3 className="mb-3 text-sub text-content-muted">{label}</h3>
                <Covers items={list} onPick={bring} verb="Cambiar" />
              </section>
            ),
        )}
      </div>
    );

  return (
    <>
      <div className="mb-5 [@media(max-height:700px)]:mb-1 flex h-11 items-center justify-center">
        {past.length > 0 && (
          <Button variant="ghost" onClick={() => bring(past[past.length - 1])}>Deshacer</Button>
        )}
        <Button variant="ghost" onClick={() => setView("search")}>Buscar uno</Button>
        {chosen.length > 0 && (
          <Button variant="ghost" onClick={() => setView("chosen")}>
            {chosen.length === 1 ? "1 elegido" : `${chosen.length} elegidos`}
          </Button>
        )}
      </div>
      {cards.length > 0 ? (
        <RecordDeck cards={cards} onAnswer={answer} />
      ) : (
        <p className="max-w-[26ch] text-balance text-body text-content-muted">
          No hay más por aquí. Busca los que falten o sigue adelante.
        </p>
      )}
    </>
  );
}

function Covers({ items, onPick, verb }: { items: StartItem[]; onPick: (i: StartItem) => void; verb: string }) {
  return (
    <ul className={items.length < 3 ? "flex justify-center gap-3" : GRID}>
      {items.map((r) => (
        <li key={keyOf(r)} className={items.length < 3 ? "w-28" : ""}>
          <button
            type="button"
            onClick={() => onPick(r)}
            aria-label={`${verb} ${r.title}, ${r.artist}`}
            title={`${r.title} · ${r.artist}`}
            className="pressable block w-full"
          >
            <RetryImg src={r.cover} alt="" className="aspect-square w-full rounded-[3px] bg-fill-subtle object-cover" />
            <span className="mt-1.5 block truncate text-caption text-content-muted">{r.title}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Search({ hide, onPick, onClose }: { hide: Set<string>; onPick: (i: StartItem) => void; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const { addable, pending, degraded, belowMinimum, searchNow, retry } = useCatalogueSearch({
    query,
    mode: "vinyls",
    localVinilos: [],
    allVinilos: [],
  });
  const asked = query.trim();
  const rows = asked
    ? addable.slice(0, 24).map(fromCatalogue).filter((r) => !hide.has(albumKey(r)))
    : [];
  return (
    <div className="flex w-full flex-1 flex-col items-center">
      <input
        type="search"
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          searchNow();
          e.currentTarget.blur();
        }}
        placeholder="Disco o artista"
        aria-label="Buscar un disco"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        className="h-12 w-full max-w-md appearance-none border-b border-line bg-transparent text-center !text-title font-medium text-paper outline-none transition-colors placeholder:text-content-faint focus:border-line-focus [&::-webkit-search-cancel-button]:hidden"
      />
      <Button variant="ghost" className="mt-3" onClick={onClose}>
        Volver
      </Button>
      <div className="mt-6 w-full">
        {rows.length > 0 ? (
          <Covers items={rows} onPick={onPick} verb="Elegir" />
        ) : !asked ? null : pending || belowMinimum ? (
          <div aria-hidden className={GRID}>
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="aspect-square w-full rounded-[3px]" />
            ))}
          </div>
        ) : (
          <div role="status" className="mt-4 text-sub text-content-muted">
            <p>{degraded ? "El catálogo no contesta ahora mismo." : `No encontramos «${asked}» en vinilo.`}</p>
            {degraded && (
              <Button className="mt-4" onClick={retry}>
                Reintentar
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
