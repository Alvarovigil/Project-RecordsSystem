"use client";

import RackAudience, { RackAudienceLine } from "@/components/community/RackAudience";
import CloseButton from "@/components/ui/CloseButton";
import { genreLabel } from "@/lib/doors";
import Link from "next/link";

import { useEffect, useMemo, useRef, useState } from "react";
import ListHoverCard from "@/components/community/ListHoverCard";
import Select from "@/components/ui/Select";
import { useRepository } from "@/hooks/useRepository";
import { useBackToClose } from "@/hooks/useBackToClose";
import type { Collaborator } from "@/lib/data/types";
import Confirm from "@/components/ui/Confirm";
import { useToast } from "@/components/ui/Toast";
import { publicUrl, share as shareNative } from "@/lib/platform";
import CollaboratorsSheet, { LeaveRack } from "@/components/community/CollaboratorsSheet";
import { type Collection, type SortMode, SORT_LABELS, sortedVinylIds, RACK_NAME_MAX } from "@/lib/collections";
import { coverFor } from "@/lib/cover";
import Avatar from "@/components/ui/Avatar";
import type { ListVisibility, ListWithRecord } from "@/lib/data/types";

/** Predefined lists are told apart by what they are, not by their id. */
const kindOf = (cols: Collection[], id: string) =>
  cols.find((c) => c.id === id)?.kind ?? "custom";
/** la colección y la lista de deseos no son racks, y no se las llama así */
const WHAT: Record<string, string> = { collection: "colección", wishlist: "lista de deseos" };
const whatIs = (kind?: string) => WHAT[kind ?? ""] ?? "rack";
const isPrimaryIn = (cols: Collection[], id: string) => kindOf(cols, id) !== "custom";
import type { Vinyl } from "@/lib/types";

import RackMark from "@/components/ui/RackMark";
import RetryImg from "@/components/ui/RetryImg";
import Tooltip from "@/components/ui/Tooltip";

type Props = {
  open: boolean;
  onClose: () => void;
  collections: Collection[];
  activeId: string;
  onActivate: (id: string) => void;
  /** el id del rack nuevo; null si no se ha creado (ya se ha dicho por qué) */
  onCreate: (name: string, visibility?: ListVisibility) => Promise<string | null>;
  /** buscar un disco para el rack que se está viendo */
  onSearch: (query?: string) => void;
  /** la dirección de un rack, si alguien más puede abrirla */
  linkOf: (id: string) => string | null;
  /** compartir la lista de deseos, si aquí se puede */
  onShareWishes?: () => void;
  /** está vacía pero su enlace sigue abriendo: quitarlo */
  onStopWishes?: () => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onToggleVinyl: (collectionId: string, vinylId: string) => void;
  onDeleteVinyl: (vinylId: string) => void;
  onSetSort: (collectionId: string, sortBy: SortMode) => void;
  onReorder: (collectionId: string, fromIdx: number, toIdx: number) => void;
  onSetVisibility: (collectionId: string, visibility: ListVisibility) => void;
  /** lists made by other people that you follow */
  followed: ListWithRecord[];
  /** up to a few cover URLs per kept list, so its row looks like your own */
  followedCovers: Record<string, string[]>;
  onUnfollowList: (listId: string) => void;
  /** open a kept list on this shelf instead of navigating away from it */
  onOpenFollowed: (list: ListWithRecord) => void;
  visibilityOf: (collectionId: string) => ListVisibility;
  /** who you are, so an invitation knows who is sending it */
  myId: string;
  /** the preview shows what lists are, without letting you dismantle them */
  preview?: boolean;
  allVinilos: Vinyl[];
  /** los tuyos: de lo que se puede llenar un rack */
  mine: Vinyl[];
  /** se ha pedido editar este rack desde otra pantalla */
  editAsk?: string | null;
};

function vinylsOf(c: Collection, all: Vinyl[]) {
  return c.vinylIds
    .map((id) => all.find((v) => v.id === id))
    .filter((v): v is Vinyl => !!v);
}

function statsFor(c: Collection, all: Vinyl[]) {
  const vs = vinylsOf(c, all);
  if (vs.length === 0) {
    return { count: 0, last: null as Vinyl | null, topGenre: null, decades: null, artists: 0 };
  }
  const last = vs[vs.length - 1];
  const genreCount = new Map<string, number>();
  vs.forEach((v) => {
    if (v.genre) genreCount.set(v.genre, (genreCount.get(v.genre) ?? 0) + 1);
  });
  const topGenre = [...genreCount.entries()].sort((a, b) => b[1] - a[1])[0];
  const years = vs.map((v) => v.year).filter((y) => y && y > 1900);
  const minY = years.length ? Math.min(...years) : null;
  const maxY = years.length ? Math.max(...years) : null;
  const decades =
    minY && maxY
      ? minY === maxY
        ? `${minY}`
        : `${Math.floor(minY / 10) * 10}s – ${Math.floor(maxY / 10) * 10}s`
      : null;
  const artists = new Set(vs.map((v) => v.artist)).size;
  return { count: vs.length, last, topGenre, decades, artists };
}

export default function CollectionsOverlay({
  open,
  onClose,
  collections,
  activeId,
  onActivate,
  onCreate,
  onSearch,
  linkOf,
  onShareWishes,
  onStopWishes,
  onRename,
  onDelete,
  onToggleVinyl,
  onDeleteVinyl,
  onSetSort,
  onReorder,
  onSetVisibility,
  followed,
  followedCovers,
  onUnfollowList,
  onOpenFollowed,
  visibilityOf,
  myId,
  allVinilos,
  mine,
  editAsk,
  preview = false,
}: Props) {
  const [editId, setEditId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newVisibility, setNewVisibility] = useState<ListVisibility>("public");
  const [creating, setCreating] = useState(false);
  /** el rack recién hecho: se abre para llenarlo, con el buscador a mano */
  const [bornId, setBornId] = useState<string | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  /** lo que se va a borrar, a la espera del sí */
  const [deleting, setDeleting] = useState<Collection | null>(null);
  const [stopping, setStopping] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameId, setRenameId] = useState<string | null>(null);
  /**
   * The hover card waits half a second before it exists.
   *
   * Without the delay it fires on the way past — you cross three rows reaching
   * for a fourth and three panels flash at you. Half a second is long enough to
   * separate "passing over" from "looking at", and short enough that nobody
   * experiences it as waiting.
   */
  const [hovered, setHovered] = useState<{ list: ListWithRecord; el: HTMLElement } | null>(null);
  /** the list whose collaborators are open, if any */
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [leavingId, setLeavingId] = useState<string | null>(null);

  /**
   * Who else can write in the list on screen.
   *
   * Asked for per list rather than for all of them: a shelf with twenty lists
   * would otherwise open twenty requests to answer a question about one.
   */
  const repo = useRepository();
  /** con el rack del que son: al pasar a otro, no se le quedan los del anterior */
  const [shared, setShared] = useState<{ listId: string; people: Collaborator[] } | null>(null);
  const sharedWith = shared?.listId === activeId ? shared.people : [];
  useEffect(() => {
    if (!open || !activeId) return setShared(null);
    let alive = true;
    repo
      .collaboratorsOf(activeId)
      .then((all) => alive && setShared({ listId: activeId, people: all.filter((c) => c.role !== "owner") }))
      .catch(() => alive && setShared(null));
    return () => {
      alive = false;
    };
  }, [repo, open, activeId, sharingId]);
  const openTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  /** dwell on a row and the card appears; move on and it is gone */
  const arm = (list: ListWithRecord, el: HTMLElement) => {
    clearTimeout(closeTimer.current);
    clearTimeout(openTimer.current);
    openTimer.current = setTimeout(() => setHovered({ list, el }), 500);
  };

  /**
   * Leaving closes it, with just enough of a bridge to cross the gap.
   *
   * Closing on the exact frame the pointer leaves the row would make the card
   * unreachable — there are ten pixels between them, and crossing those pixels
   * means having left. 120ms is below the threshold anyone perceives as a
   * delay, and entering the card cancels it outright.
   */
  const disarm = () => {
    clearTimeout(openTimer.current);
    closeTimer.current = setTimeout(() => setHovered(null), 120);
  };

  const keepOpen = () => clearTimeout(closeTimer.current);
  const closeNow = () => {
    clearTimeout(openTimer.current);
    clearTimeout(closeTimer.current);
    setHovered(null);
  };

  useEffect(
    () => () => {
      clearTimeout(openTimer.current);
      clearTimeout(closeTimer.current);
    },
    [],
  );
  const [listFilter, setListFilter] = useState("");

  useEffect(() => {
    if (!open) {
      setEditId(null);
      setNewName("");
      setRenaming(false);
      setRenameId(null);
      setListFilter("");
    }
  }, [open]);

  useEffect(() => {
    if (open && editAsk) setEditId(editAsk);
  }, [open, editAsk]);

  // el teclado entra en el panel al abrirlo, y vuelve a donde estaba al cerrarlo
  useEffect(() => {
    if (!open) return;
    const from = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    panel?.focus({ preventScroll: true });
    return () => {
      const now = document.activeElement;
      if (from?.isConnected && (!now || now === document.body || panel?.contains(now))) {
        from.focus({ preventScroll: true });
      }
    };
  }, [open]);

  /* Escape deshace un paso, no el panel entero: quita la tarjeta, o vuelve de
     editar a los racks. Lo que se está escribiendo lo atiende su campo. En
     document, para ir antes que la estantería, que escucha en window. */
  useEffect(() => {
    if (!open || !(editId || hovered)) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.body.dataset.sheetOpen) return;
      e.preventDefault();
      if (hovered) setHovered(null);
      else setEditId(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, editId, hovered]);

  // al volver de editar o de renombrar se va el campo que tenía el teclado: el
  // foco no se pierde en la página, se queda en el panel
  useEffect(() => {
    if (open && document.activeElement === document.body) panelRef.current?.focus({ preventScroll: true });
  }, [open, editId, renaming, renameId]);

  // «atrás» del navegador, igual: un paso, y nunca la pantalla de debajo
  useBackToClose(open, () => (editId ? setEditId(null) : onClose()));

  const create = async () => {
    const name = newName.trim();
    if (!name || creating) return;
    setCreating(true);
    const id = await onCreate(name, newVisibility);
    setCreating(false);
    // sin crear, lo escrito sigue ahí para volver a intentarlo
    if (!id) return;
    setNewName("");
    setNewVisibility("public");
    onActivate(id);
    setBornId(id);
    setEditId(id);
  };

  const editing = editId ? collections.find((c) => c.id === editId) : null;
  const active = collections.find((c) => c.id === activeId);
  /** quien lo comparte contigo, o con quien lo compartes tú */
  const people: Person[] = [
    ...(active?.sharedBy ? [active.sharedBy] : []),
    ...sharedWith
      .filter((c) => !active?.sharedBy || c.profile.id !== myId)
      .map((c) => ({ ...c.profile, pending: c.pending })),
  ];
  const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const matching = listFilter.trim()
    ? collections.filter((c) => norm(c.name).includes(norm(listFilter.trim())))
    : collections;

  /**
   * The two you always have, then everything you made.
   *
   * Mi Colección and Lista de deseos are not lists in the same sense as the
   * rest: you never created them, you cannot delete them, and one of them is
   * everything you own. Sorted in among "Rock 🤘" they read as peers, and the
   * eye has to check the name of each row to find the one it wanted. Above a
   * rule, they are furniture — always in the same place, found without reading.
   *
   * Order inside the pair is fixed too: what you have before what you want.
   */
  const primary = matching
    .filter((c) => isPrimaryIn(collections, c.id))
    .sort((a, b) => (kindOf(collections, a.id) === "collection" ? -1 : 1));
  const custom = matching.filter((c) => !isPrimaryIn(collections, c.id));
  const visibleCollections = [...primary, ...custom];
  const activeStats = useMemo(
    () => (active ? statsFor(active, allVinilos) : null),
    [active, allVinilos],
  );

  return (
    <>
      <div
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-black/50 transition-opacity duration-500 ${
          open ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      />

      <aside
        ref={panelRef}
        tabIndex={-1}
        aria-label="Racks"
        inert={!open}
        className={`fixed top-0 left-0 bottom-0 z-50 w-full outline-none max-w-[380px] bg-[#0a0a0a] text-paper border-r border-paper/[0.04] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-full flex flex-col">
          <header className="flex items-center justify-between px-6 pt-6 pb-3">
            <span className="label text-paper/50">
              {editing ? `Editar ${whatIs(editing.kind)}` : "Racks"}
            </span>
            {editing ? (
              <button
                onClick={() => {
                  setEditId(null);
                  // este botón se va: el teclado se queda en el panel
                  panelRef.current?.focus({ preventScroll: true });
                }}
                className="hit label text-paper/50 hover:text-paper transition"
              >
                ← Atrás
              </button>
            ) : (
              // el aspa acaba donde el contenido; la cabecera no crece por ella
              <CloseButton onClick={onClose} className="-my-[9px] -mr-[11px]" />
            )}
          </header>

          {editing ? (
            <EditPanel
              key={editing.id}
              editing={editing}
              born={editing.id === bornId}
              link={linkOf(editing.id)}
              onShareWishes={editing.kind === "wishlist" ? onShareWishes : undefined}
              onStopWishes={editing.kind === "wishlist" && onStopWishes ? () => setStopping(true) : undefined}
              onSearch={onSearch}
              onDelete={() => setDeleting(editing)}
              allVinilos={allVinilos}
              mine={mine}
              isPrimary={isPrimaryIn(collections, editing.id)}
              isLibrary={kindOf(collections, editing.id) === "collection"}
              visibility={visibilityOf(editing.id)}
              preview={preview}
              onShare={() => setSharingId(editing.id)}
              sharedCount={sharedWith.length}
              onSetVisibility={onSetVisibility}
              onRename={onRename}
              onToggleVinyl={onToggleVinyl}
              onDeleteVinyl={onDeleteVinyl}
              onSetSort={onSetSort}
              onReorder={onReorder}
            />
          ) : (
            <>
            <div data-scrollable className="min-h-0 flex-1 overflow-y-auto">
              {active && (
                <section className="px-6">
                  {/* title */}
                  {renaming ? (
                    <input
                      autoFocus
                      defaultValue={active.name}
                      maxLength={RACK_NAME_MAX}
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        if (v && v !== active.name) onRename(active.id, v);
                        setRenaming(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                        if (e.key === "Escape") {
                          e.preventDefault();
                          e.currentTarget.value = active.name;
                          setRenaming(false);
                        }
                      }}
                      className="h-[41px] w-full bg-transparent border-b border-paper/20 py-1 text-[22px] font-medium text-paper outline-none focus:border-paper/60"
                    />
                  ) : (
                    <h2 className="flex h-[41px] items-center gap-2 text-[22px] font-medium leading-tight tracking-tight">
                      <Tooltip label={active.name} cut>
                        <span className="truncate">{active.name}</span>
                      </Tooltip>
                      {isPrimaryIn(collections, active.id) && (
                        <Lock className="mt-1" size={12} />
                      )}
                    </h2>
                  )}

                  {activeStats && (
                    <>
                      <p className="mt-2 text-[12px] text-paper/50">
                        {activeStats.count} {activeStats.count === 1 ? "disco" : "discos"} · {activeStats.artists}{" "}
                        {activeStats.artists === 1 ? "artista" : "artistas"}
                      </p>

                      {/* Las mismas filas en todos los racks, con una raya
                          donde no hay dato: si la ficha cambiara de alto,
                          saltaría la lista que tiene debajo. */}
                      <dl className="mt-5 text-[13px]">
                        <Row label="Discos" value={String(activeStats.count)} />
                        <Row label="Última inc." value={activeStats.last?.title} />
                        <Row
                          label="Top género"
                          value={activeStats.topGenre && `${activeStats.topGenre[0]} · ${activeStats.topGenre[1]}`}
                        />
                        <Row label="Décadas" value={activeStats.decades} />
                        <Row
                          label={active.sharedBy ? "Compartido por" : "Compartido con"}
                          value={people.length > 0 && <People people={people} />}
                        />
                      </dl>
                    </>
                  )}

                  {/* action row */}
                  <div className="mt-5 flex items-center gap-1 nest-lg ring-1 ring-inset ring-paper/[0.06] nest-p-1">
                    <button
                      onClick={() => setEditId(active.id)}
                      className="hit-y flex-1 rounded-in bg-paper/5 px-3 py-1.5 text-[12px] text-paper transition hover:bg-paper/10"
                    >
                      Editar {whatIs(active.kind)} →
                    </button>
                    {active.kind === "wishlist" && active.vinylIds.length > 0 && onShareWishes && (
                      <button
                        onClick={onShareWishes}
                        className="hit-y rounded-in px-3 py-1.5 text-[12px] text-paper/70 transition hover:bg-paper/5 hover:text-paper"
                      >
                        Compartir
                      </button>
                    )}
                    {active.kind === "wishlist" && onStopWishes && (
                      <button
                        onClick={() => setStopping(true)}
                        className="hit-y rounded-in px-3 py-1.5 text-[12px] text-paper/70 transition hover:bg-paper/5 hover:text-paper"
                      >
                        Dejar de compartir
                      </button>
                    )}
                    {active.sharedBy && (
                      <button
                        onClick={() => setLeavingId(active.id)}
                        className="hit-y rounded-in px-3 py-1.5 text-[12px] text-paper/70 transition hover:bg-paper/5 hover:text-paper"
                      >
                        Salir del rack
                      </button>
                    )}
                    {!active.sharedBy && !isPrimaryIn(collections, active.id) && (
                      <button
                        onClick={() => setRenaming(true)}
                        className="hit-y rounded-in px-3 py-1.5 text-[12px] text-paper/70 transition hover:bg-paper/5 hover:text-paper"
                      >
                        Renombrar
                      </button>
                    )}
                    {!preview && !active.sharedBy && collections.length > 1 && !isPrimaryIn(collections, active.id) && (
                      <button
                        onClick={() => {
                          setDeleting(active);
                        }}
                        className="hit-y rounded-in px-3 py-1.5 text-[12px] text-paper/50 transition hover:bg-red-500/10 hover:text-red-400"
                      >
                        Borrar
                      </button>
                    )}
                  </div>

                </section>
              )}

              {/* every list in one place: the active one is marked, the rest
                  are one click away. No "current vs others" split to parse. */}
              <div className="mt-7 px-6 pb-3 border-b border-paper/[0.04] flex items-baseline justify-between">
                <span className="label text-paper/50">
                  Tus racks · {collections.filter((c) => !isPrimaryIn(collections, c.id)).length}
                </span>
                {collections.length > 6 && (
                  <input
                    value={listFilter}
                    onChange={(e) => setListFilter(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== "Escape" || !listFilter) return;
                      e.preventDefault();
                      setListFilter("");
                    }}
                    aria-label="Filtrar por nombre"
                    placeholder="Filtrar…"
                    className="-my-2.5 w-[110px] bg-transparent py-2.5 text-right text-[12px] text-paper outline-none placeholder:text-content-muted"
                  />
                )}
              </div>

              {/* gap, not space-y: Tailwind's space-y is a three-selector rule
                  and it silently outranks any margin an item sets on itself —
                  which is how the divider ended up 4px from the row above and
                  12px from the one below. With gap, what a child asks for
                  composes instead of being overruled. */}
              <ul className="flex flex-col gap-1 px-3 py-3">
                {visibleCollections.map((c, i) => {
                  // the rule goes between the pair and the rest, and only when
                  // there is something on both sides of it
                  const startsCustom =
                    i === primary.length && primary.length > 0 && custom.length > 0;
                  const s = statsFor(c, allVinilos);
                  const isActive = c.id === activeId;
                  // one cover reads better than a mosaic at 36px
                  const cover = vinylsOf(c, allVinilos).filter((v) => v.cover).pop();
                  return (
                    <li
                      key={c.id}
                      // 4px of gap + 8px of margin above, 12px of padding
                      // below: the rule sits centred in its own space
                      className={`group relative ${startsCustom ? "mt-2 border-t border-paper/10 pt-3" : ""}`}
                    >
                      {renameId === c.id ? (
                        <input
                          autoFocus
                          defaultValue={c.name}
                          maxLength={RACK_NAME_MAX}
                          onBlur={(e) => {
                            const v = e.target.value.trim();
                            if (v && v !== c.name) onRename(c.id, v);
                            setRenameId(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                            if (e.key === "Escape") {
                              e.preventDefault();
                              e.currentTarget.value = c.name;
                              setRenameId(null);
                            }
                          }}
                          className="w-full rounded-md border border-paper/25 bg-transparent px-4 py-3 text-[14px] text-paper outline-none"
                        />
                      ) : (
                        <button
                          onClick={() => onActivate(c.id)}
                          onDoubleClick={() => !c.sharedBy && !isPrimaryIn(collections, c.id) && setRenameId(c.id)}
                          className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left transition ${
                            isActive
                              ? "bg-paper/[0.10]"
                              : "bg-paper/[0.03] hover:bg-paper/[0.07]"
                          }`}
                        >
                          <RackMark
                            cover={cover?.cover}
                            count={s.count}
                            size={36}
                            loading="eager"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                              <span className="truncate text-[14px] text-paper">{c.name}</span>
                              {isPrimaryIn(collections, c.id) && (
                                <Lock size={10} />
                              )}
                            </span>
                            <span className="mt-0.5 block text-[12px] text-paper/50">
                              {s.count} {s.count === 1 ? "disco" : "discos"}
                              {isActive ? " · viendo ahora" : ""}
                            </span>
                          </span>
                        </button>
                      )}

                      {/* per-row actions, revealed on hover */}
                      {renameId !== c.id && (
                        <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-0.5 reveal-on-hover transition">
                          <RowAction
                            label="Editar discos"
                            onClick={() => {
                              onActivate(c.id);
                              setEditId(c.id);
                            }}
                          >
                            <g
                              stroke="currentColor"
                              strokeWidth="1"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              fill="none"
                            >
                              <path d="M7.9 1.6 L10.4 4.1 L4.3 10.2 L1.4 10.6 L1.8 7.7 Z" />
                              <path d="M6.6 2.9 L9.1 5.4" opacity="0.55" />
                            </g>
                          </RowAction>
                          {!preview && !c.sharedBy && !isPrimaryIn(collections, c.id) && (
                            <RowAction
                              label="Borrar el rack"
                              danger
                              onClick={() => {
                                setDeleting(c);
                              }}
                            >
                              <g
                                stroke="currentColor"
                                strokeWidth="1"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                fill="none"
                              >
                                <path d="M2 3.4 H10" />
                                <path d="M4.7 3.4 V2.2 H7.3 V3.4" />
                                <path d="M3.1 3.4 L3.6 10 H8.4 L8.9 3.4" />
                                <path d="M5.1 5.4 V8.4 M6.9 5.4 V8.4" opacity="0.55" />
                              </g>
                            </RowAction>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
                {visibleCollections.length === 0 && (
                  <li className="px-4 py-3 text-[12px] text-paper/50">
                    Ningún rack con ese nombre
                  </li>
                )}
              </ul>

              {/* Lists you follow. Kept apart on purpose: they are not yours
                  to edit, and mixing them into your own would blur whose
                  collection you are looking at. */}
              {followed.length > 0 && (
                <>
                  <div className="mt-8 flex items-baseline justify-between border-y border-paper/[0.07] px-6 py-3">
                    <span className="label text-paper/50">
                      Guardados de otra gente
                    </span>
                    <span className="text-micro tabular-nums text-content-muted">
                      {followed.length}
                    </span>
                  </div>
                  <ul className="flex flex-col gap-1 px-3 py-3">
                    {followed.map((l) => {
                      const covers = followedCovers[l.id] ?? [];
                      return (
                        <li key={l.id}>
                          {/* Exactly the row an owned list gets — same square,
                              same type, same weight — because in your
                              collection that is what it is: a shelf you can
                              open. What makes it not yours is one small face on
                              the corner of the cover, and everything else moves
                              into the card that appears when you dwell on it. */}
                          <button
                            onClick={() => {
                              onOpenFollowed(l);
                              onClose();
                            }}
                            onMouseEnter={(e) => arm(l, e.currentTarget)}
                            onMouseLeave={disarm}
                            className="flex w-full items-center gap-3 rounded-md bg-paper/[0.03] px-3 py-2.5 text-left transition hover:bg-paper/[0.07]"
                          >
                            <span className="relative shrink-0">
                              <RackMark cover={covers[0]} count={l.itemCount} size={36} loading="eager" />
                              {/* A shadow, not a ring.
                                  A ring has to match the surface behind it, and
                                  this one sits on a translucent row that
                                  changes tint on hover — so it never matched
                                  and read as a patch. A shadow needs to match
                                  nothing and separates the badge from the
                                  artwork under it on any background. */}
                              <span
                                className="absolute -bottom-1 -right-1 rounded-full shadow-[0_0_0_2px_rgba(10,10,10,0.85)]"
                              >
                                <Avatar
                                  name={l.owner.displayName}
                                  handle={l.owner.username}
                                  src={l.owner.avatarUrl}
                                  size="xxs"
                                />
                              </span>
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[14px] text-paper">{l.title}</span>
                              <span className="mt-0.5 block truncate text-[12px] text-paper/50">
                                {l.itemCount} {l.itemCount === 1 ? "disco" : "discos"} · de{" "}
                                {l.owner.displayName}
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}

            </div>
              {/* fuera de lo que se desplaza: con veinte racks, crear otro
                  seguía estando al final del todo */}
              <div className="shrink-0 border-t border-paper/[0.07] px-6 py-4">
                <div className="flex items-center gap-3">
                  {/* a field cannot carry the 44px layer, so its label does: a
                      tap above or below the line still lands in the field. The
                      field sits over the layer, so a tap on it still places
                      the caret where it falls. */}
                  <label className="hit-y flex-1">
                  <input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    maxLength={RACK_NAME_MAX}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void create();
                      if (e.key === "Escape" && newName) {
                        e.preventDefault();
                        setNewName("");
                      }
                    }}
                    placeholder="Rack nuevo"
                    aria-label="Nombre del rack nuevo"
                    className="relative z-[1] w-full bg-transparent border-b border-paper/[0.07] py-1.5 text-[13px] text-paper outline-none placeholder:text-content-muted focus:border-paper/60 transition"
                  />
                  </label>
                  <button
                    onClick={() => void create()}
                    disabled={!newName.trim() || creating}
                    className="hit label text-paper/60 hover:text-paper transition disabled:opacity-25"
                  >
                    Crear
                  </button>
                </div>
                {newName.trim() && (
                  <div className="pt-3">
                    {collections.some((c) => norm(c.name) === norm(newName.trim())) && (
                      <p role="status" className="mb-2 text-caption text-content-muted">
                        Ya tienes uno que se llama así.
                      </p>
                    )}
                    <RackAudienceLine value={newVisibility} onChange={setNewVisibility} />
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </aside>

      {/* Everything a kept list is that yours is not: whose it is, whether you
          follow them, and how to stop keeping it. Out of the row, so the row
          can be a row. */}
      {/* Sharing lives in the same panel now, one press from the list it is
          about — not on a different screen behind a different button. */}
      <CollaboratorsSheet
        open={Boolean(sharingId)}
        onClose={() => setSharingId(null)}
        listId={sharingId ?? ""}
        listTitle={collections.find((c) => c.id === sharingId)?.name ?? ""}
        isOwner={!collections.find((c) => c.id === sharingId)?.sharedBy}
        myId={myId}
      />

      <LeaveRack
        open={Boolean(leavingId)}
        onClose={() => setLeavingId(null)}
        listId={leavingId ?? ""}
        listTitle={collections.find((c) => c.id === leavingId)?.name ?? ""}
      />

      <Confirm
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`Se borrará «${deleting?.name ?? ""}»`}
        body="Desaparece para ti y para quien lo vea o lo edite contigo. Los discos siguen en tu colección. No se puede deshacer."
        confirmLabel="Borrar el rack"
        onConfirm={() => {
          if (deleting) onDelete(deleting.id);
          setDeleting(null);
          setEditId(null);
        }}
      />

      <Confirm
        open={stopping}
        onClose={() => setStopping(false)}
        title="El enlace dejará de abrirse"
        body="Si vuelves a compartir tus deseos, será otro distinto."
        confirmLabel="Quitar enlace"
        onConfirm={() => {
          onStopWishes?.();
          setStopping(false);
        }}
      />

      {hovered && (
        <ListHoverCard
          list={hovered.list}
          anchor={hovered.el}
          count={hovered.list.itemCount}
          onUnfollow={() => onUnfollowList(hovered.list.id)}
          onEnter={keepOpen}
          onClose={closeNow}
        />
      )}
    </>
  );
}

function RowAction({
  label,
  onClick,
  children,
  danger = false,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  danger?: boolean;
}) {
  return (
    <Tooltip label={label}>
      <button
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        aria-label={label}
        className={`hit-y flex h-7 w-7 items-center justify-center rounded-sm bg-ink/70 text-paper/50 backdrop-blur-sm transition hover:bg-ink ${
          danger ? "hover:text-red-400" : "hover:text-paper"
        }`}
      >
        <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
          {children}
        </svg>
      </button>
    </Tooltip>
  );
}

/** El candado del rack que siempre está. */
function Lock({ size, className = "" }: { size: number; className?: string }) {
  const why = "No se borra ni se renombra";
  return (
    <Tooltip label={why}>
      <span role="img" aria-label={why} className={`shrink-0 text-content-faint ${className}`}>
        <svg width={size} height={size} viewBox="0 0 12 12" fill="none" aria-hidden>
          <rect x="2.5" y="5.5" width="7" height="5" rx="0.6" stroke="currentColor" />
          <path d="M4 5.5V4a2 2 0 1 1 4 0v1.5" stroke="currentColor" />
        </svg>
      </span>
    </Tooltip>
  );
}

type Person = { id: string; username: string; displayName: string; avatarUrl?: string | null; pending?: boolean };

/** El primero con su nombre y los demás en su cara: siempre una sola línea. */
function People({ people: [first, ...rest] }: { people: Person[] }) {
  const title = (p: Person) => p.displayName + (p.pending ? " · Invitación pendiente" : "");
  const face = (p: Person) => (
    <Tooltip key={p.id} label={title(p)}>
      <span className={`shrink-0 ${p.pending ? "opacity-50" : ""}`}>
        <Avatar name={p.displayName} handle={p.username} src={p.avatarUrl} size="xxs" />
      </span>
    </Tooltip>
  );
  return (
    <span className="flex h-full items-center justify-end gap-1.5">
      {face(first)}
      <Tooltip label={title(first)} cut>
        <span className="truncate">{first.displayName}</span>
      </Tooltip>
      {rest.slice(0, 3).map(face)}
      {rest.length > 3 && (
        <Tooltip label={rest.slice(3).map(title).join(", ")}>
          <span>+{rest.length - 3}</span>
        </Tooltip>
      )}
    </span>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex h-8 items-center gap-3 border-b border-paper/[0.04] last:border-b-0">
      <dt className="text-paper/50 w-[32%]">{label}</dt>
      <dd className="flex-1 text-right text-paper/85 truncate">{value || "—"}</dd>
    </div>
  );
}

function EditPanel({
  editing,
  allVinilos,
  mine,
  isPrimary,
  isLibrary,
  visibility,
  onShare,
  sharedCount,
  onSetVisibility,
  onRename,
  onToggleVinyl,
  onDeleteVinyl,
  onSetSort,
  onReorder,
  preview = false,
  born,
  link,
  onShareWishes,
  onStopWishes,
  onSearch,
  onDelete,
}: {
  /** se acaba de crear */
  born: boolean;
  link: string | null;
  onShareWishes?: () => void;
  onStopWishes?: () => void;
  onSearch: (query?: string) => void;
  onDelete: () => void;
  editing: Collection;
  allVinilos: Vinyl[];
  mine: Vinyl[];
  isPrimary: boolean;
  /** Mi Colección is the library itself: taking a record out means deleting it */
  isLibrary: boolean;
  visibility: ListVisibility;
  /** open the collaborators sheet for this list */
  onShare: () => void;
  /** how many people are already in it, pending included */
  sharedCount: number;
  onSetVisibility: (collectionId: string, visibility: ListVisibility) => void;
  onRename: (id: string, name: string) => void;
  onToggleVinyl: (collectionId: string, vinylId: string) => void;
  onDeleteVinyl: (vinylId: string) => void;
  onSetSort: (collectionId: string, sortBy: SortMode) => void;
  onReorder: (collectionId: string, fromIdx: number, toIdx: number) => void;
  preview?: boolean;
}) {
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const sortBy = editing.sortBy ?? "custom";

  const toast = useToast();
  const share = async () => {
    const result = await shareNative({ title: editing.name, url: publicUrl(link ?? "") });
    if (result === "copied") toast.show("Enlace copiado");
    if (result === "failed") toast.show("No se ha podido copiar el enlace.", { tone: "error" });
  };

  const [addQuery, setAddQuery] = useState("");
  const [addGenre, setAddGenre] = useState("");

  const orderedIds = sortedVinylIds(editing, allVinilos);
  const orderedVinilos = orderedIds
    .map((id) => allVinilos.find((v) => v.id === id))
    .filter((v): v is Vinyl => !!v);
  const [leaving, setLeaving] = useState<Vinyl | null>(null);
  /* A los deseos no se añade desde lo que ya tienes: pasar un disco a deseos lo
     saca de la colección y de tus racks, y aquí era un «+» sin preguntar. */
  const outside = useMemo(
    () => (editing.kind === "wishlist" ? [] : mine.filter((v) => !editing.vinylIds.includes(v.id))),
    [editing.kind, editing.vinylIds, mine],
  );

  /**
   * Finding a record among everything you own, from inside the list.
   *
   * "Añadir discos" listed the entire library — thirty-one rows here, and
   * three hundred for anybody with a real collection — so adding the record
   * you had in mind meant scrolling past everything you did not. A field and a
   * genre are the two cuts that work on a music library: you either know what
   * it is called, or you know what kind of night you are building.
   *
   * The genres are the ones actually present in what is left to add, with
   * their counts. A dropdown offering a genre that yields nothing is a menu
   * that lies.
   */
  const genres = useMemo(() => {
    const count = new Map<string, number>();
    for (const v of outside) if (v.genre) count.set(v.genre, (count.get(v.genre) ?? 0) + 1);
    return [...count.entries()].sort((a, b) => b[1] - a[1]);
  }, [outside]);

  const notInCol = useMemo(() => {
    const norm = (t: string) =>
      t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const q = norm(addQuery.trim());
    return outside.filter(
      (v) =>
        (!addGenre || v.genre === addGenre) &&
        (!q || norm(`${v.title} ${v.artist}`).includes(q)),
    );
  }, [outside, addQuery, addGenre]);

  return (
    <>
      {/* title block */}
      <div className="px-6 pb-5">
        {isPrimary || editing.sharedBy ? (
          <div className="text-[20px] leading-tight text-paper">{editing.name}</div>
        ) : (
          <input
            // si el nombre no se guarda, el campo vuelve al que sigue teniendo
            key={editing.name}
            defaultValue={editing.name}
            maxLength={RACK_NAME_MAX}
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (v && v !== editing.name) onRename(editing.id, v);
              else e.target.value = editing.name;
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                e.currentTarget.value = editing.name;
              }
              if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
            }}
            aria-label="Nombre del rack"
            className="w-full bg-transparent border-b border-paper/[0.07] py-1 text-[20px] leading-tight text-paper outline-none focus:border-paper/60 transition"
          />
        )}
      </div>

      {/* one field per rule, label left / value right — the count lives with
          the list below, so it isn't stated twice */}
      <div className="border-y border-paper/[0.07] px-6">
        {/* Who can see it. The wishlist stays private by nature: what you want
            to buy is nobody else's business unless you say so. */}
        {!preview && !editing.sharedBy && (
          <div className="border-b border-paper/[0.07] py-4">
            <RackAudience
              value={visibility}
              onChange={(v) => onSetVisibility(editing.id, v)}
              ownLink={Boolean(onShareWishes)}
            />
          </div>
        )}

        {(onStopWishes || (editing.vinylIds.length > 0 && (link || onShareWishes))) && (
          <div className="flex items-center justify-between gap-4 border-b border-paper/[0.06] py-3">
            <span className="label text-paper/50">Enlace</span>
            <button
              onClick={() => (onStopWishes ?? onShareWishes ?? (() => void share()))()}
              className="text-[13px] text-paper/70 transition hover:text-paper"
            >
              {onStopWishes ? "Dejar de compartir →" : "Compartir →"}
            </button>
          </div>
        )}

        {/* Sharing sits with sort and visibility because it is the same kind
            of fact: something true about the list rather than about a record
            in it. It was on a different screen behind a different button,
            which is why nobody found it. */}
        {!preview && !isPrimary && (
          <div className="flex items-center justify-between gap-4 border-b border-paper/[0.06] py-3">
            <span className="label text-paper/50">
              Compartido con
            </span>
            <button
              onClick={onShare}
              className="text-[13px] text-paper/70 transition hover:text-paper"
            >
              {editing.sharedBy ? "Ver quién, o salir →" : sharedCount > 0 ? `${sharedCount} · Gestionar →` : "Invitar →"}
            </button>
          </div>
        )}

        <div className={`flex items-center justify-between gap-4 py-3 ${editing.sharedBy ? "hidden" : ""}`}>
          <span className="label text-paper/50">Orden</span>
          <Select
            label="Orden de los discos"
            value={sortBy}
            onChange={(m) => onSetSort(editing.id, m)}
            options={(Object.keys(SORT_LABELS) as SortMode[]).map((m) => ({
              value: m,
              label: SORT_LABELS[m],
            }))}
          />
        </div>
      </div>

      <div data-scrollable className="flex-1 overflow-y-auto pb-6">
        {/* section header — stays put while the list scrolls under it */}
        <div className="sticky top-0 z-10 flex items-baseline justify-between bg-[#0a0a0a] px-6 pb-2 pt-5">
          <span className="label text-paper/50">
            Discos
          </span>
          <span className="text-micro tabular-nums text-content-muted">
            {orderedVinilos.length}
          </span>
        </div>
        <ul className="px-3">
          {orderedVinilos.map((v, idx) => {
            const customIdx = editing.vinylIds.indexOf(v.id);
            const draggable = sortBy === "custom";
            const isDragging = dragIdx === customIdx;
            const isOver = overIdx === customIdx && dragIdx !== null && dragIdx !== customIdx;
            return (
              <li
                key={v.id}
                draggable={draggable}
                onDragStart={(e) => {
                  if (!draggable) return;
                  setDragIdx(customIdx);
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragEnd={() => {
                  setDragIdx(null);
                  setOverIdx(null);
                }}
                onDragOver={(e) => {
                  if (!draggable || dragIdx === null) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (overIdx !== customIdx) setOverIdx(customIdx);
                }}
                onDrop={(e) => {
                  if (!draggable || dragIdx === null) return;
                  e.preventDefault();
                  if (dragIdx !== customIdx) onReorder(editing.id, dragIdx, customIdx);
                  setDragIdx(null);
                  setOverIdx(null);
                }}
                className={`group flex items-center gap-2 px-3 py-2 rounded-control transition ${
                  isDragging ? "opacity-30" : "hover:bg-paper/[0.04]"
                } ${isOver ? "bg-paper/[0.08] outline outline-1 outline-paper/20" : ""} ${
                  draggable ? "cursor-grab active:cursor-grabbing" : ""
                }`}
              >
                {sortBy === "custom" && (
                  <span
                    className="text-paper/25 group-hover:text-paper/60 transition leading-none text-[12px] select-none"
                    aria-hidden
                  >
                    ⋮⋮
                  </span>
                )}
                {/* A record is a picture with a name on it. Editing a list by
                    reading two columns of type is proofreading; with the
                    sleeve there you recognise what you are about to remove
                    before you have finished reading its title. */}
                <RetryImg
                  src={coverFor(v)}
                  alt=""
                  loading="lazy"
                  className="h-8 w-8 shrink-0 rounded-[2px] object-cover"
                />
                <span className="min-w-0 flex-1 truncate text-[12px]">
                  <span className="text-paper">{v.title}</span>
                  <span className="ml-2 text-paper/50">{v.artist}</span>
                  {v.year ? <span className="ml-2 text-content-muted">{v.year}</span> : null}
                </span>
                <button
                  hidden={preview && isLibrary}
                  onClick={() => {
                    if (isLibrary) {
                      // Mi Colección: removing means deleting the vinyl entirely
                      setLeaving(v);
                    } else {
                      // any other list: just take it out of this list
                      onToggleVinyl(editing.id, v.id);
                    }
                  }}
                  className="reveal-on-hover label text-content-faint hover:text-danger transition px-2"
                  aria-label={isLibrary ? "Eliminar permanentemente" : "Quitar"}
                >
                  {isLibrary ? "Eliminar" : "Quitar"}
                </button>
              </li>
            );
          })}
          {orderedVinilos.length === 0 && (
            <li className="px-3 py-3 text-[12px] text-paper/50">
              {outside.length > 0 && !isLibrary ? "Aquí no hay discos todavía. Elige de los tuyos:" : "Aquí no hay discos todavía."}
            </li>
          )}
        </ul>

        {/* add more */}
        {outside.length > 0 && !isLibrary && (
          <>
            {/* same rhythm as the section above: label left, count right */}
            <div className="mt-6 flex items-baseline justify-between border-t border-paper/[0.07] px-6 pb-2 pt-5">
              <span className="label text-paper/50">
                Añadir discos
              </span>
              <span className="text-micro tabular-nums text-content-muted">
                {notInCol.length}
                {notInCol.length !== outside.length && (
                  <span className="text-content-muted"> / {outside.length}</span>
                )}
              </span>
            </div>

            <div className="flex items-center gap-2 px-6 pb-3">
              <input
                value={addQuery}
                onChange={(e) => setAddQuery(e.target.value)}
                autoFocus={born}
                onKeyDown={(e) => {
                  if (e.key !== "Escape" || !addQuery) return;
                  e.preventDefault();
                  setAddQuery("");
                }}
                placeholder="Buscar en tu colección"
                aria-label="Buscar un disco para añadir"
                className="h-8 min-w-0 flex-1 border-b border-paper/[0.12] bg-transparent text-[12px] text-paper outline-none transition-colors placeholder:text-content-muted focus:border-paper/40"
              />
              <div className="shrink-0">
                <Select
                  label="Filtrar por género"
                  value={addGenre}
                  onChange={setAddGenre}
                  options={[
                    { value: "", label: "Todos los géneros" },
                    ...genres.map(([g, n]) => ({ value: g, label: genreLabel(g) ?? g, hint: String(n) })),
                  ]}
                />
              </div>
            </div>
            {notInCol.length === 0 && (
              <p className="px-6 pb-2 text-[12px] text-paper/50">
                Nada que coincida en tu colección. {addGenre && "Prueba con otro género."}
              </p>
            )}
            <ul className="px-3">
              {notInCol.map((v) => (
                <li key={v.id}>
                  <button
                    onClick={() => onToggleVinyl(editing.id, v.id)}
                    className="group/add flex w-full items-center gap-2 rounded-control px-3 py-2 text-left text-[12px] text-paper/55 transition hover:bg-paper/[0.04]"
                  >
                    <RetryImg
                      src={coverFor(v)}
                      alt=""
                      loading="lazy"
                      className="h-8 w-8 shrink-0 rounded-[2px] object-cover opacity-60 transition group-hover/add:opacity-100"
                    />
                    <span className="min-w-0 flex-1 truncate">
                      <span className="text-paper">{v.title}</span>
                      <span className="ml-2 text-paper/50">{v.artist}</span>
                    </span>
                    <span
                      aria-hidden
                      className="shrink-0 text-sub text-content-faint transition group-hover/add:text-paper"
                    >
                      +
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {/* lo que no se tiene todavía también se puede meter: sin esto, con la
            colección vacía no había por dónde seguir */}
        <button
          onClick={() => onSearch(addQuery.trim())}
          className="mx-6 mt-4 rounded-control bg-paper/5 px-3 py-2 text-[12px] text-paper transition hover:bg-paper/10"
        >
          {addQuery.trim() ? `Buscar «${addQuery.trim()}» en el catálogo` : "Buscar un disco que no tienes"}
        </button>
      </div>

      {/* borrar está también donde se edita, y siempre en el mismo sitio */}
      {!preview && !isPrimary && !editing.sharedBy && (
        <div className="shrink-0 border-t border-paper/[0.07] px-6 py-3">
          <button
            onClick={onDelete}
            className="hit-y text-[12px] text-paper/50 transition hover:text-danger"
          >
            Borrar rack
          </button>
        </div>
      )}

      <Confirm
        open={Boolean(leaving)}
        onClose={() => setLeaving(null)}
        title="Saldrá de tu colección"
        body={`${leaving?.title ?? ""} saldrá también de todos tus racks.`}
        confirmLabel="Eliminar"
        onConfirm={() => {
          if (leaving) onDeleteVinyl(leaving.id);
          setLeaving(null);
        }}
      />
    </>
  );
}
