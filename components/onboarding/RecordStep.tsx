"use client";

import { useMemo, useRef, useState } from "react";
import RetryImg from "@/components/ui/RetryImg";
import Tooltip from "@/components/ui/Tooltip";
import { Check } from "@/components/record/PickTile";
import type { DiscogsResult } from "@/hooks/useCatalogueSearch";
import { artistSlug, isNobody } from "@/lib/artist";
import { haptic } from "@/lib/platform";
import { albumKey, keyOf, type Shelf, type StartItem } from "@/lib/starter/plan";
import { moreOf, unique, withMore } from "@/lib/starter/shelf";
import { recordsFor } from "@/lib/starter/tastes";
import Finder, { fromCatalogue, Label, Rows } from "./Finder";

/** las sugerencias, de más a menos conocidas: a partir de aquí ya se busca */
const OFFER = 40;
/**
 * ¿Qué discos tienes o quieres?: se buscan, o se tocan los que se reconocen.
 *
 * El buscador es el de la aplicación, y debajo solo unas pocas sugerencias. Al
 * tocar una salen más de ese artista, y así se van pareciendo a lo que hay en
 * casa. Lo elegido se ve al lado, ya puesto en la estantería.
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
  /** lo que ya estaba elegido al llegar y lo que se ha buscado: aparte, para poder quitarlo */
  const [kept, setKept] = useState(() => unique([...own, ...wish]));
  const [order, setOrder] = useState(() => recordsFor(tastes));

  const shelfOf = useMemo(() => {
    const m = new Map<string, Shelf>();
    for (const r of wish) m.set(keyOf(r), "wish");
    for (const r of own) m.set(keyOf(r), "own");
    return m;
  }, [own, wish]);

  const apart = new Set(kept.map(albumKey));
  const offered = order.filter((r) => !hide.has(albumKey(r)) && !apart.has(albumKey(r)));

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
      const rows = (results ?? []).map((x) => ({ ...fromCatalogue(x), format: x.format, have: x.have }));
      setOrder((all) => withMore(all, item, moreOf(item.artist, rows, all)));
    } catch {
      askedFor.current.delete(slug);
    }
  };

  const toggle = (item: StartItem, shelf: Shelf, searched: boolean) => {
    const key = keyOf(item);
    const off = shelfOf.get(key) === shelf;
    const without = (list: StartItem[]) => list.filter((x) => keyOf(x) !== key);
    haptic("tick");
    onChange({
      own: shelf === "own" && !off ? [...without(own), item] : without(own),
      wish: shelf === "wish" && !off ? [...without(wish), item] : without(wish),
    });
    if (off) return;
    if (searched) setKept((all) => unique([item, ...all]));
    void bringMore(item);
  };

  const row = (searched: boolean) => {
    const one = (r: StartItem) => (
      <Row item={r} at={shelfOf.get(keyOf(r))} onToggle={(to) => toggle(r, to, searched)} />
    );
    return one;
  };
  return (
    <Finder hide={hide} row={row(true)}>
      {kept.length > 0 && (
        <>
          <Label>Elegidos</Label>
          <Rows items={kept} keyOf={keyOf}>
            {row(false)}
          </Rows>
        </>
      )}
      <Label>Sugerencias</Label>
      <Rows items={offered.slice(0, OFFER)} keyOf={keyOf}>
        {row(false)}
      </Rows>
    </Finder>
  );
}

/** Un disco: tocarlo es tenerlo, y el corazón es quererlo. */
function Row({ item, at, onToggle }: { item: StartItem; at?: Shelf; onToggle: (to: Shelf) => void }) {
  return (
    <div className="group relative">
      <button
        type="button"
        onClick={() => onToggle("own")}
        aria-pressed={at === "own"}
        aria-label={`Lo tengo: ${item.title}, ${item.artist}`}
        className="flex h-16 w-full items-center gap-3 rounded-[6px] text-left"
      >
        <RetryImg
          src={item.cover}
          alt=""
          loading="lazy"
          draggable={false}
          className="h-12 w-12 shrink-0 rounded-[3px] bg-fill-subtle object-cover"
        />
        <span className="min-w-0 flex-1 pr-12">
          <span className="block truncate text-body text-paper">{item.title}</span>
          <span className="block truncate text-caption text-content-muted">{item.artist}</span>
        </span>
        <Tooltip label={at === "own" ? "Quitar" : "Lo tengo"} side="top">
          <span
            aria-hidden
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors duration-fast ${
              at === "own"
                ? "bg-paper text-ink"
                : "text-content-secondary ring-1 ring-inset ring-paper/20 group-hover:text-paper group-hover:ring-paper/50"
            }`}
          >
            {at === "own" ? (
              <Check size={14} />
            ) : (
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M7 2.5 V11.5 M2.5 7 H11.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            )}
          </span>
        </Tooltip>
      </button>
      <Tooltip label={at === "wish" ? "Quitar" : "Lo quiero"} side="top">
        <button
          type="button"
          onClick={() => onToggle("wish")}
          aria-pressed={at === "wish"}
          aria-label={`Lo quiero: ${item.title}, ${item.artist}`}
          className={`pressable absolute right-9 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center transition-colors duration-fast ${
            at === "wish" ? "text-paper" : "text-content-muted hover:text-paper"
          }`}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 22 22"
            fill={at === "wish" ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="M11 18.5 C5.2 14.6 2.6 11.6 2.6 8.3 A4.4 4.4 0 0 1 11 6.4 A4.4 4.4 0 0 1 19.4 8.3 C19.4 11.6 16.8 14.6 11 18.5 Z" />
          </svg>
        </button>
      </Tooltip>
    </div>
  );
}
