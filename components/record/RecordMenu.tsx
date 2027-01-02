"use client";

import { useLayoutEffect, useRef, useState } from "react";
import RackChoice from "@/components/community/RackChoice";
import { Chevron, NewRackRow } from "@/components/community/RackRow";
import RecordChoices from "@/components/record/RecordChoices";
import { AddIcon, BackIcon, OwnIcon, RackIcon, TrashIcon, WishIcon } from "@/components/record/RecordIcons";
import Button from "@/components/ui/Button";
import { MENU_ROW } from "@/components/ui/Popover";
import { SheetRow } from "@/components/ui/Sheet";
import { findCollection, findWishlist, type Collection } from "@/lib/collections";
import { alsoGoneFor } from "@/lib/shared-collection";
import type { Vinyl } from "@/lib/types";

/** con menos, se encuentra antes mirando que escribiendo */
const SEARCH_FROM = 8;

type Level = "main" | "racks" | "delete" | "wish";

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/**
 * Lo que se le hace al disco abierto.
 *
 * Primero, pocas órdenes y siempre las mismas: guardarlo en un rack; su portada
 * y su edición; sacarlo de donde está. Los racks van en un segundo nivel, que
 * es donde puede haber cuarenta. La colección no es uno de ellos: si el disco
 * no está en ella, meterlo es la primera orden.
 */
export default function RecordMenu({
  vinyl,
  collections,
  activeCollectionId,
  coverOf,
  onAddTo,
  onRemoveFrom,
  onCreateList,
  onDelete,
  onCover,
  onEdition,
  onOwn,
  onDone,
  stepBack,
}: {
  vinyl: Vinyl;
  collections: Collection[];
  activeCollectionId: string;
  coverOf?: (vinylId: string) => string | null;
  onAddTo: (collectionId: string) => void;
  onRemoveFrom: (collectionId: string) => void;
  onCreateList?: (name: string) => Promise<string> | string;
  onDelete: () => void;
  onCover: () => void;
  onEdition?: () => void;
  /** «Ya lo tengo» desde la lista de deseos, con su salida; si no, entra sin más */
  onOwn?: () => void;
  onDone: () => void;
  /** aquí deja qué hace Escape: volver un nivel, y si lo ha hecho */
  stepBack: React.RefObject<() => boolean>;
}) {
  const [level, setLevel] = useState<Level>("main");
  const [draft, setDraft] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const was = useRef<{ level: Level; height: number } | null>(null);
  const go = (to: Level) => {
    was.current = { level, height: box.current?.offsetHeight ?? 0 };
    setLevel(to);
  };

  const has = (c: Collection) => c.vinylIds.includes(vinyl.id);
  const home = findCollection(collections);
  const wishlist = findWishlist(collections);
  const racks = collections.filter((c) => c !== home && c !== wishlist);
  const owned = Boolean(home && has(home));
  const wished = Boolean(wishlist && has(wishlist));
  const holding = racks.filter(has).length;

  useLayoutEffect(() => {
    stepBack.current = () => {
      if (level === "main") return false;
      // a medio nombrar un rack nuevo, lo que se deja es eso
      if (document.activeElement?.matches("[data-new] input")) {
        setDraft((n) => n + 1);
        return true;
      }
      go("main");
      return true;
    };
  });

  /* De un nivel a otro el panel crece o encoge desde su botón, y el foco pasa a
     lo que se va a usar; al volver, a la fila por la que se entró. */
  useLayoutEffect(() => {
    const el = box.current;
    const from = was.current;
    if (!el || !from) return;
    was.current = null;
    const first =
      level === "main"
        ? el.querySelector<HTMLElement>(`[data-to="${from.level}"] button`)
        : ((matchMedia("(pointer: fine)").matches && el.querySelector<HTMLElement>("[data-search]")) ||
          el.querySelector<HTMLElement>("[data-first] button"));
    first?.focus({ preventScroll: true });
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const how = { duration: 180, easing: "cubic-bezier(0.23, 1, 0.32, 1)" };
    el.animate([{ height: `${from.height}px` }, { height: `${el.offsetHeight}px` }], how);
    const side = level === "main" ? -10 : 10;
    for (const part of el.children)
      part.animate([{ opacity: 0, transform: `translateX(${side}px)` }, { opacity: 1, transform: "none" }], how);
  }, [level]);

  const leaveFor = (act: () => void) => () => {
    onDone();
    act();
  };

  return (
    <div ref={box} className="flex min-h-0 flex-col justify-end overflow-hidden">
      {level === "racks" ? (
        <Racks
          racks={racks}
          has={has}
          activeCollectionId={activeCollectionId}
          coverOf={coverOf}
          onAddTo={onAddTo}
          onRemoveFrom={onRemoveFrom}
          onCreateList={onCreateList}
          draft={draft}
          onBack={() => go("main")}
        />
      ) : level === "main" ? (
        <>
          <Group>
            {home && !owned && (
              <SheetRow
                icon={wished ? <OwnIcon /> : <AddIcon />}
                label={wished ? "Ya lo tengo" : "Añadir a mi colección"}
                onClick={leaveFor(onOwn ?? (() => onAddTo(home.id)))}
              />
            )}
            <div data-to="racks">
              <SheetRow
                icon={<RackIcon />}
                label="Guardar en un rack"
                detail={
                  <span className="-mr-1 flex items-center gap-1.5">
                    {holding > 0 && `En ${holding}`}
                    <Chevron />
                  </span>
                }
                onClick={() => go("racks")}
              />
            </div>
          </Group>
          {(owned || wished || holding > 0) && (
            <Group>
              <RecordChoices vinyl={vinyl} onCover={leaveFor(onCover)} onEdition={onEdition && leaveFor(onEdition)} />
            </Group>
          )}
          {(owned || wished) && (
            <Group>
              {owned && wishlist && (
                <div data-to="wish">
                  <SheetRow icon={<WishIcon />} label="Pasar a deseos" onClick={() => go("wish")} />
                </div>
              )}
              {owned && (
                <div data-to="delete">
                  <SheetRow icon={<TrashIcon />} label="Eliminar de mi colección" danger onClick={() => go("delete")} />
                </div>
              )}
              {!owned && wishlist && (
                <SheetRow
                  icon={<TrashIcon />}
                  label="Quitar de deseos"
                  danger
                  onClick={leaveFor(() => onRemoveFrom(wishlist.id))}
                />
              )}
            </Group>
          )}
        </>
      ) : (
        <Ask
          vinyl={vinyl}
          deleting={level === "delete"}
          racks={racks.filter((c) => !c.sharedBy && has(c)).length}
          also={alsoGoneFor(home?.sharedWith)}
          onCancel={() => go("main")}
          onConfirm={leaveFor(() => (level === "delete" ? onDelete() : wishlist && onAddTo(wishlist.id)))}
        />
      )}
    </div>
  );
}

const Group = ({ children }: { children: React.ReactNode }) => (
  <div className="shrink-0 border-t border-line py-1.5 first:border-t-0">{children}</div>
);

/**
 * Tus racks, y en cuáles está.
 *
 * Se marca y se desmarca sin salir. El orden es el de cuando se entró, los que
 * lo tienen primero; si se reordenara al pulsar, la fila se iría de debajo del
 * ratón. Solo se mueve la lista: volver, buscar y crear uno están siempre.
 */
function Racks({
  racks,
  has,
  activeCollectionId,
  coverOf,
  onAddTo,
  onRemoveFrom,
  onCreateList,
  draft,
  onBack,
}: {
  racks: Collection[];
  has: (c: Collection) => boolean;
  activeCollectionId: string;
  coverOf?: (vinylId: string) => string | null;
  onAddTo: (collectionId: string) => void;
  onRemoveFrom: (collectionId: string) => void;
  onCreateList?: (name: string) => Promise<string> | string;
  /** cambia al descartar un nombre a medias: la fila vuelve a su botón */
  draft: number;
  onBack: () => void;
}) {
  const create = useRef<HTMLDivElement>(null);
  const [started] = useState(draft);
  useLayoutEffect(() => {
    if (draft !== started) create.current?.querySelector("button")?.focus();
  }, [draft, started]);
  const [many] = useState(racks.length >= SEARCH_FROM);
  const [filter, setFilter] = useState("");
  const list = useRef<HTMLUListElement>(null);
  const [order] = useState(() => [...racks.filter(has), ...racks.filter((c) => !has(c))].map((c) => c.id));
  // el recién creado no está en el orden: va el primero, que es donde se ve
  const all = [...racks].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const shown = all.filter((c) => plain(c.name).includes(plain(filter.trim())));
  const holding = racks.filter(has).length;

  return (
    <>
      <div className="flex shrink-0 items-center border-b border-line py-1.5 pr-4">
        <button
          type="button"
          onClick={onBack}
          className={`pressable nest-gap-1.5 mx-1.5 min-w-0 flex-1 font-medium text-paper hover:bg-fill focus-visible:bg-fill ${MENU_ROW}`}
        >
          <span className="flex w-7 shrink-0 justify-center text-content-muted">
            <BackIcon />
          </span>
          <span className="sr-only">Volver. </span>
          Tus racks
        </button>
        <span className="shrink-0 text-caption text-content-muted" aria-live="polite">
          {holding ? `En ${holding}` : "En ninguno"}
        </span>
      </div>
      {many && (
        <div className="shrink-0 border-b border-line px-4 py-3">
          <input
            data-search
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              list.current?.scrollTo(0, 0);
            }}
            onKeyDown={(e) => {
              if (e.key !== "ArrowDown") return;
              e.preventDefault();
              list.current?.querySelector("button")?.focus();
            }}
            placeholder="Buscar rack…"
            aria-label="Buscar rack"
            className="block w-full bg-transparent text-sub text-paper outline-none placeholder:text-content-muted"
          />
        </div>
      )}
      {/* con buscador, el alto no cambia con lo que se escribe */}
      <ul
        ref={list}
        data-first={racks.length > 0 || undefined}
        className={`fade-end overflow-y-auto overscroll-contain nest-p-1.5 ${many ? "h-[300px] min-h-0" : "min-h-0 flex-1"}`}
      >
        {shown.map((c) => (
          <li key={c.id}>
            <RackChoice
              rack={c}
              held={has(c)}
              viewing={c.id === activeCollectionId}
              coverOf={coverOf}
              onAdd={() => onAddTo(c.id)}
              onRemove={() => onRemoveFrom(c.id)}
            />
          </li>
        ))}
        {shown.length === 0 && (
          <li className="px-2.5 py-2 text-caption text-content-muted">
            {racks.length ? "Ningún rack con ese nombre" : "Aún no tienes racks"}
          </li>
        )}
      </ul>
      {onCreateList && (
        <div ref={create} data-new data-first={racks.length === 0 || undefined} className="shrink-0 border-t border-line nest-p-1.5">
          <NewRackRow
            key={draft}
            onCreate={async (name) => {
              const id = await onCreateList(name);
              if (!id) return;
              onAddTo(id);
              setFilter("");
              list.current?.scrollTo(0, 0);
            }}
          />
        </div>
      )}
    </>
  );
}

function Ask({
  vinyl,
  deleting,
  racks,
  also,
  onCancel,
  onConfirm,
}: {
  vinyl: Vinyl;
  deleting: boolean;
  /** de cuántos racks tuyos sale también */
  racks: number;
  also: React.ReactNode;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="shrink-0 p-4">
      <p className="text-sub text-paper">{deleting ? "¿Eliminar este disco?" : "¿Pasarlo a tus deseos?"}</p>
      <p className="mt-1 text-caption text-content-muted">
        {vinyl.title} saldrá de tu colección
        {racks > 0 && ` y de ${racks} ${racks === 1 ? "rack" : "racks"}`}.{also}
      </p>
      <div data-first className="mt-4 flex gap-2">
        <Button size="sm" variant="ghost" block onClick={onCancel}>
          Cancelar
        </Button>
        <Button size="sm" variant={deleting ? "danger" : "primary"} block onClick={onConfirm}>
          {deleting ? "Eliminar" : "Pasar a deseos"}
        </Button>
      </div>
    </div>
  );
}
