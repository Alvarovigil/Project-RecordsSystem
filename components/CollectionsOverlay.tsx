"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import CollaboratorsSheet from "@/components/community/CollaboratorsSheet";
import ListHoverCard from "@/components/community/ListHoverCard";
import { AUDIENCE, RackAudienceLine } from "@/components/community/RackAudience";
import RackEditor from "@/components/community/RackEditor";
import RackMenu from "@/components/community/RackMenu";
import RackRow, { SLIM } from "@/components/community/RackRow";
import Avatar from "@/components/ui/Avatar";
import CloseButton from "@/components/ui/CloseButton";
import Confirm from "@/components/ui/Confirm";
import LayerLink from "@/components/ui/LayerLink";
import PanelHead, { PANEL_END, PanelFact } from "@/components/ui/PanelHead";
import RackMark from "@/components/ui/RackMark";
import { useToast } from "@/components/ui/Toast";
import Tooltip from "@/components/ui/Tooltip";
import { useBackToClose } from "@/hooks/useBackToClose";
import { useRepository } from "@/hooks/useRepository";
import { RACK_NAME_MAX, type Collection, type SortMode } from "@/lib/collections";
import { askOwn } from "@/lib/data";
import type { Collaborator, ListVisibility, ListWithRecord } from "@/lib/data/types";
import { publicUrl, share as shareNative } from "@/lib/platform";
import { rackFacts, rackOfCollection, rackOfList } from "@/lib/rack";
import { listTitleFor } from "@/lib/list-title";
import type { Vinyl } from "@/lib/types";

/** Predefined lists are told apart by what they are, not by their id. */
const kindOf = (cols: Collection[], id: string) =>
  cols.find((c) => c.id === id)?.kind ?? "custom";
/** la colección y la lista de deseos no son racks, y no se las llama así */
const WHAT: Record<string, string> = { collection: "colección", wishlist: "lista de deseos" };
const whatIs = (kind?: string) => WHAT[kind ?? ""] ?? "rack";
const isPrimaryIn = (cols: Collection[], id: string) => kindOf(cols, id) !== "custom";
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
  /** la dirección de un rack, se pueda abrir ya o no */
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
  onSetVisibility: (collectionId: string, visibility: ListVisibility) => Promise<unknown>;
  /** lists made by other people that you follow */
  followed: ListWithRecord[];
  /** up to a few cover URLs per kept list, so its row looks like your own */
  followedCovers: Record<string, string[]>;
  onUnfollowList: (listId: string) => void;
  /** open a kept list on this shelf instead of navigating away from it */
  onOpenFollowed: (list: ListWithRecord) => void;
  /** el guardado que se está viendo, con sus discos; null si es uno tuyo */
  guest: { list: ListWithRecord; items: Vinyl[]; loading?: boolean } | null;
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
  guest,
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
  const [stopping, setStopping] = useState(false);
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

  /**
   * Who else can write in the list on screen.
   *
   * Asked for per list rather than for all of them: a shelf with twenty lists
   * would otherwise open twenty requests to answer a question about one.
   */
  const repo = useRepository();
  const toast = useToast();
  /** con el rack del que son: al pasar a otro, no se le quedan los del anterior */
  const [shared, setShared] = useState<{ listId: string; people: Collaborator[] } | null>(null);
  const guestId = guest?.list.id;
  const sharedWith = shared?.listId === activeId ? shared.people : [];
  useEffect(() => {
    if (!open || !activeId || guestId) return setShared(null);
    let alive = true;
    repo
      .collaboratorsOf(activeId)
      .then((all) => alive && setShared({ listId: activeId, people: all.filter((c) => c.role !== "owner") }))
      .catch(() => alive && setShared(null));
    return () => {
      alive = false;
    };
  }, [repo, open, activeId, guestId, sharingId]);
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
  }, [open, editId, renameId]);

  // «atrás» del navegador, igual: un paso, y nunca la pantalla de debajo
  useBackToClose(open, () => (editId ? setEditId(null) : onClose()));

  const create = async () => {
    const name = newName.trim();
    if (!name || creating || askOwn()) return;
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
  const active = guest ? undefined : collections.find((c) => c.id === activeId);
  /** quien lo comparte contigo, o con quien lo compartes tú */
  const people: Person[] = [
    ...(active?.sharedBy ? [active.sharedBy] : []),
    ...(shared?.listId === activeId
      ? sharedWith.filter((c) => c.profile.id !== myId).map((c) => ({ ...c.profile, pending: c.pending }))
      : // la colección ya dice con quién se comparte, antes de preguntar por los pendientes
        (active?.sharedWith ?? [])),
  ];
  const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  // la colección y los deseos, siempre arriba y en ese orden; luego, los tuyos
  const primary = collections
    .filter((c) => isPrimaryIn(collections, c.id))
    .sort((a) => (kindOf(collections, a.id) === "collection" ? -1 : 1));
  const custom = collections.filter((c) => !isPrimaryIn(collections, c.id));
  const matching = custom.filter((c) => norm(c.name).includes(norm(listFilter.trim())));
  const facts = useMemo(() => {
    if (guest) return rackFacts(guest.items);
    const byId = new Map(allVinilos.map((v) => [v.id, v]));
    return rackFacts((active?.vinylIds ?? []).flatMap((id) => byId.get(id) ?? []));
  }, [active, guest, allVinilos]);
  const coverOf = useMemo(() => {
    const covers = new Map(allVinilos.map((v) => [v.id, v.cover]));
    return (id: string) => covers.get(id) ?? null;
  }, [allVinilos]);

  const share = async (title: string, path: string | null) => {
    const result = await shareNative({ title, url: publicUrl(path ?? "") });
    if (result === "copied") toast.show("Enlace copiado");
    if (result === "failed") toast.show("No se ha podido copiar el enlace.", { tone: "error" });
  };

  /** los tres puntos de cada uno: los mismos en su ficha, en su fila y al editarlo */
  const menuOf = (c: Collection) => {
    const own = !c.sharedBy;
    const custom = !isPrimaryIn(collections, c.id);
    const wishes = c.kind === "wishlist";
    const seen = visibilityOf(c.id);
    const link = !wishes && c.vinylIds.length > 0 && linkOf(c.id) && (own || seen === "public");
    const library = c.kind === "collection";
    // a un rack ya no se invita; si es de antes, se ve quién quedaba dentro
    const several = Boolean(c.sharedBy) || (c.id === activeId && sharedWith.length > 0);
    return {
      id: c.id,
      name: c.name,
      what: whatIs(c.kind),
      onShare: wishes ? (c.vinylIds.length > 0 ? onShareWishes : undefined) : link ? () => void share(c.name, linkOf(c.id)) : undefined,
      shareLabel: library ? "Compartir enlace" : undefined,
      onOpenUp: link && own && seen === "private" ? () => onSetVisibility(c.id, "unlisted") : undefined,
      onStopSharing: wishes && onStopWishes ? () => setStopping(true) : undefined,
      onRename: own && custom ? (name: string) => onRename(c.id, name) : undefined,
      onPeople: !preview && (library || (custom && several)) ? () => setSharingId(c.id) : undefined,
      peopleLabel: library ? (c.sharedWith?.length ? "Con quién la compartes" : "Compartir con alguien") : undefined,
      onDelete:
        !preview && own && custom
          ? () => {
              onDelete(c.id);
              setEditId(null);
            }
          : undefined,
      canLeave: !preview && !own,
    };
  };

  const guestLink = guest ? `/u/${guest.list.owner.username}/${guest.list.slug}` : "";
  const guestTitle = guest ? listTitleFor(guest.list, false) : "";
  const forget = (id: string) => {
    onUnfollowList(id);
    // si era el que se veía, detrás vuelve a estar lo tuyo
    if (id === guestId) onActivate(activeId);
  };

  const row = (c: Collection) => (
    <li key={c.id}>
      {renameId === c.id ? (
        <div className={`${SLIM} bg-fill`}>
          <RackMark cover={rackOfCollection(c, coverOf).cover} count={c.vinylIds.length} size={28} />
          <input
            autoFocus
            onFocus={(e) => e.currentTarget.select()}
            defaultValue={c.name}
            maxLength={RACK_NAME_MAX}
            aria-label="Nombre del rack"
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (v && v !== c.name) onRename(c.id, v);
              setRenameId(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                e.preventDefault();
                e.currentTarget.value = c.name;
                setRenameId(null);
              }
            }}
            className="min-w-0 flex-1 bg-transparent text-sub text-paper outline-none"
          />
        </div>
      ) : (
        <RackRow
          rack={rackOfCollection(c, coverOf)}
          density="slim"
          active={!guest && c.id === activeId}
          onClick={() => onActivate(c.id)}
          onDoubleClick={() => !c.sharedBy && !isPrimaryIn(collections, c.id) && (askOwn() || setRenameId(c.id))}
          actions={
            <RackMenu
              {...menuOf(c)}
              label={`Opciones de ${c.name}`}
              onEdit={() => {
                if (askOwn()) return;
                onActivate(c.id);
                setEditId(c.id);
              }}
              className="h-7 w-7 rounded-full"
            />
          }
        />
      )}
    </li>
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
        className={`fixed top-0 left-0 bottom-0 z-50 w-full outline-none md:max-w-[320px] bg-surface text-paper border-r border-line-overlay transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-full flex flex-col">
          {/* la misma barra en las dos vistas: nada salta al pasar de una a otra */}
          <header className="flex h-12 shrink-0 items-center justify-between pl-5 pr-2.5">
            {editing ? (
              <button
                type="button"
                onClick={() => {
                  setEditId(null);
                  // este botón se va: el teclado se queda en el panel
                  panelRef.current?.focus({ preventScroll: true });
                }}
                className="hit flex items-center gap-1.5 text-sub text-content-muted transition-colors hover:text-paper"
              >
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden className="-ml-0.5">
                  <path d="M6.5 1.8 3.2 5l3.3 3.2" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Racks
              </button>
            ) : (
              <span className="text-sub text-content-muted">Racks</span>
            )}
            <CloseButton onClick={onClose} />
          </header>

          {editing ? (
            <RackEditor
              key={editing.id}
              rack={editing}
              born={editing.id === bornId}
              preview={preview}
              allVinilos={allVinilos}
              mine={mine}
              visibility={visibilityOf(editing.id)}
              ownLink={editing.kind === "wishlist" && Boolean(onShareWishes)}
              people={people.length > 0 && <Faces people={people} />}
              menu={<RackMenu {...menuOf(editing)} className="-mr-2 h-8 w-8 rounded-full hover:bg-fill" />}
              onPeople={() => setSharingId(editing.id)}
              onSetVisibility={(v) => void onSetVisibility(editing.id, v)}
              onRename={(name) => onRename(editing.id, name)}
              onToggleVinyl={(v) => onToggleVinyl(editing.id, v)}
              onDeleteVinyl={onDeleteVinyl}
              onSetSort={(by) => onSetSort(editing.id, by)}
              onReorder={(from, to) => onReorder(editing.id, from, to)}
              onSearch={onSearch}
            />
          ) : (
            <>
              {/* El que se está viendo, tuyo o guardado: siempre las mismas filas
                  y del mismo alto, para que la lista de debajo no se mueva. */}
              {guest ? (
                <Selected
                  name={guestTitle}
                  summary={guest.loading ? "" : facts.summary}
                  facts={guest.loading ? null : facts}
                  who="De"
                  value={
                    <LayerLink
                      href={`/u/${guest.list.owner.username}`}
                      className="hit-y flex min-w-0 items-center gap-1.5 transition-opacity hover:opacity-70"
                    >
                      <Avatar
                        name={guest.list.owner.displayName}
                        handle={guest.list.owner.username}
                        src={guest.list.owner.avatarUrl}
                        size="xxs"
                      />
                      <span className="truncate">{guest.list.owner.displayName}</span>
                    </LayerLink>
                  }
                >
                  <LayerLink href={guestLink} className={MAIN}>
                    Abrir su página
                  </LayerLink>
                  <RackMenu
                    id={guest.list.id}
                    name={guestTitle}
                    onShare={() => void share(guestTitle, guestLink)}
                    onForget={followed.some((l) => l.id === guestId) ? () => forget(guest.list.id) : undefined}
                    className={MORE}
                  />
                </Selected>
              ) : active ? (
                <Selected
                  name={active.name}
                  summary={facts.summary}
                  facts={facts}
                  who={
                    active.sharedBy
                      ? "Compartido por"
                      : !people.length
                        ? "Quién lo ve"
                        : active.kind !== "collection"
                          ? "Compartido con"
                          : active.sharedWith?.length
                            ? "Compartida con"
                            : "Invitación a"
                  }
                  value={people.length ? <Faces people={people} /> : AUDIENCE[visibilityOf(active.id)]}
                >
                  <button type="button" onClick={() => askOwn() || setEditId(active.id)} className={MAIN}>
                    Editar {whatIs(active.kind)}
                  </button>
                  <RackMenu {...menuOf(active)} className={MORE} />
                </Selected>
              ) : null}

              <div data-scrollable className="fade-end min-h-0 flex-1 overflow-y-auto">
                {/* lo que siempre está no son racks tuyos: va antes y sin título */}
                <ul className={`px-2.5 pt-3 ${PANEL_END}`}>{primary.map(row)}</ul>

                {custom.length > 0 && (
                  <>
                    <PanelHead title={preview ? "Racks de ejemplo" : "Tus racks"} count={custom.length} className="px-5">
                      {custom.length > 6 && (
                        <input
                          value={listFilter}
                          onChange={(e) => setListFilter(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key !== "Escape" || !listFilter) return;
                            e.preventDefault();
                            setListFilter("");
                          }}
                          aria-label="Filtrar por nombre"
                          placeholder="Filtrar"
                          className="h-9 w-28 bg-transparent text-right text-caption text-paper outline-none placeholder:text-content-muted"
                        />
                      )}
                    </PanelHead>
                    <ul className={`px-2.5 ${PANEL_END}`}>
                      {matching.map(row)}
                      {matching.length === 0 && (
                        <li className="px-2.5 py-2 text-caption text-content-muted">Ningún rack con ese nombre</li>
                      )}
                    </ul>
                  </>
                )}

                {/* aparte: no son tuyos ni se editan */}
                {followed.length > 0 && (
                  <>
                    <PanelHead title="Guardados" count={followed.length} className="px-5" />
                    <ul className={`px-2.5 ${PANEL_END}`}>
                      {followed.map((l) => (
                        <li key={l.id}>
                          <RackRow
                            rack={rackOfList(l, followedCovers[l.id]?.[0] ?? null)}
                            density="slim"
                            showOwner
                            active={l.id === guestId}
                            onClick={() => {
                              // su información pasa a estar arriba: la ficha sobra
                              closeNow();
                              if (l.id !== guestId) onOpenFollowed(l);
                            }}
                            onMouseEnter={(e) => l.id !== guestId && arm(l, e.currentTarget)}
                            onMouseLeave={disarm}
                          />
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>

              {/* fuera de lo que se desplaza: con veinte racks, crear otro
                  seguía estando al final del todo */}
              <div className="shrink-0 border-t border-line p-2.5">
                <label className={`${SLIM} cursor-text focus-within:bg-fill hover:bg-fill-subtle`}>
                  <RackMark fresh size={28} />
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
                    className="min-w-0 flex-1 bg-transparent text-sub text-paper outline-none placeholder:text-content-secondary"
                  />
                  {newName.trim() && (
                    <button
                      type="button"
                      onClick={() => void create()}
                      disabled={creating}
                      className="pressable hit-y h-6 shrink-0 rounded-full bg-paper px-2.5 text-caption font-medium text-ink disabled:opacity-40"
                    >
                      Crear
                    </button>
                  )}
                </label>
                {newName.trim() && (
                  <div className="px-2.5 pb-1 pt-2">
                    {collections.some((c) => norm(c.name) === norm(newName.trim())) && (
                      <p role="status" className="mb-1.5 text-caption text-content-muted">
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
        kind={collections.find((c) => c.id === sharingId)?.kind}
        isOwner={!collections.find((c) => c.id === sharingId)?.sharedBy}
        myId={myId}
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
          onUnfollow={() => forget(hovered.list.id)}
          onEnter={keepOpen}
          onClose={closeNow}
        />
      )}
    </>
  );
}

/** lo principal que se hace con el que se está viendo, y sus tres puntos */
const MAIN =
  "pressable flex h-9 flex-1 items-center justify-center rounded-control bg-fill text-sub text-paper transition-colors hover:bg-fill-strong";
const MORE = "h-9 w-9 rounded-control bg-fill hover:bg-fill-strong";

/** La ficha del rack que se está viendo, arriba de la columna. */
function Selected({
  name,
  summary,
  facts,
  who,
  value,
  children,
}: {
  name: string;
  summary: string;
  /** null mientras se leen: las filas están, sin decir que no hay nada */
  facts: Omit<ReturnType<typeof rackFacts>, "summary"> | null;
  /** la última fila: de quién es, con quién se comparte o quién lo ve */
  who: string;
  value: React.ReactNode;
  children: React.ReactNode;
}) {
  const waiting = facts ? null : " ";
  return (
    <section aria-label={name} className="shrink-0 border-b border-line px-5 pb-5">
      <h2 className="flex h-9 items-center text-title font-medium text-paper">
        <Tooltip label={name} cut>
          <span className="truncate">{name}</span>
        </Tooltip>
      </h2>
      <p className="h-5 truncate text-caption text-content-muted">{summary}</p>
      <dl className="mt-3">
        <PanelFact label="Último en entrar">
          {waiting ??
            (facts?.last && (
              <Tooltip label={facts.last} cut>
                <span className="truncate">{facts.last}</span>
              </Tooltip>
            ))}
        </PanelFact>
        <PanelFact label="Género principal">{waiting ?? facts?.genre}</PanelFact>
        <PanelFact label="Décadas">{waiting ?? facts?.decades}</PanelFact>
        <PanelFact label={who}>{value}</PanelFact>
      </dl>
      <div className="mt-4 flex gap-1.5">{children}</div>
    </section>
  );
}

type Person = { id: string; username: string; displayName: string; avatarUrl?: string | null; pending?: boolean };

/** Con quién se comparte: las caras, y el nombre de cada una al pasar. */
function Faces({ people }: { people: Person[] }) {
  const title = (p: Person) => p.displayName + (p.pending ? " · Invitación pendiente" : "");
  return (
    <span className="flex min-w-0 items-center gap-1">
      {people.slice(0, 3).map((p) => (
        <Tooltip key={p.id} label={title(p)}>
          <span className={p.pending ? "opacity-50" : ""}>
            <Avatar name={p.displayName} handle={p.username} src={p.avatarUrl} size="xxs" />
          </span>
        </Tooltip>
      ))}
      {/* uno solo: su nombre cabe */}
      {people.length === 1 && <span className="ml-0.5 truncate">{people[0].displayName}</span>}
      {people.length > 3 && (
        <Tooltip label={people.slice(3).map(title).join(", ")}>
          <span className="text-caption text-content-muted">+{people.length - 3}</span>
        </Tooltip>
      )}
    </span>
  );
}
