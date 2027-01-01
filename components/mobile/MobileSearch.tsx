"use client";

import type { SaySave } from "@/hooks/useLibrary";
import PlayerBar from "@/components/app/PlayerBar";
import { useEffect, useMemo, useRef, useState } from "react";
import LayerLink from "@/components/ui/LayerLink";
import RackRow, { Chevron, NewRackRow } from "@/components/community/RackRow";
import PeopleAndRacks, { ASK, TABS } from "@/components/search/PeopleAndRacks";
import Recents from "@/components/search/Recents";
import { useRecentSearches } from "@/hooks/useRecentSearches";
import { useSearchSuggestions } from "@/hooks/useSearchSuggestions";
import type { SearchMode } from "@/lib/search-door";
import { rackOfCollection } from "@/lib/rack";
import Avatar from "@/components/ui/Avatar";
import Segmented from "@/components/ui/Segmented";
import Sheet from "@/components/ui/Sheet";
import EmptyState from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { useCatalogueSearch, type DiscogsResult } from "@/hooks/useCatalogueSearch";
import { useEntryGate, useIsVisitor } from "@/hooks/useSession";
import { useSaveGuard, type ReadLibrary } from "@/hooks/useSaveGuard";
import { useBackToClose } from "@/hooks/useBackToClose";
import { useFullLayer } from "@/hooks/useFullLayer";
import BarcodeScanner, { useCanScan } from "@/components/BarcodeScanner";
import type { ListVisibility } from "@/lib/data/types";
import OwnedSheet from "@/components/OwnedSheet";
import { HeardSong, LISTEN_HINT, MicIcon, SongSheet, useSongSearch } from "@/components/SongSearch";
import { countryLabel } from "@/lib/doors";
import { addsSomething, alreadyIn, asksFirst, findOwned, indexOwned, ownedLine, seenFrom } from "@/lib/owned";
import { findWishlist } from "@/lib/collections";
import type { Collection } from "@/lib/collections";
import type { Vinyl } from "@/lib/types";
import CatalogueNotice from "@/components/ui/CatalogueNotice";
import CatalogueSheet from "@/components/CatalogueSheet";

import RetryImg from "@/components/ui/RetryImg";

/** lo que pasa con un guardado: su promesa, o la lista donde ya estaba */
type Saving = { done?: Promise<boolean> | void; held?: Collection | null };

/**
 * Adding a record, on a phone.
 *
 * The desktop version of this is a command palette: floating at 12vh, driven by
 * ↑↓ and ↵, with a picker that pops out of a hover-revealed button. Every one of
 * those affordances is missing on a phone, so the same overlay there is a small
 * box with a keyboard covering two thirds of it and controls too small to hit.
 *
 * This is the phone's own screen instead:
 *
 * - **Full height, field under the thumb-free top**, so the keyboard opening
 *   doesn't shove the results out of the screen.
 * - **One tap saves.** There is a destination bar showing where things are
 *   going and a tap to change it — but the common case, "add this to the list
 *   I'm already in", is one press, and it is confirmed with an undo instead of
 *   a dialogue.
 * - **Scanning gets a full-width row, not a 16px icon.** Arriving with a sleeve
 *   in your hand is the most physical thing this app does, and on a phone it is
 *   also the fastest way in. On a desktop it is a curiosity.
 * - **Cancelar, in words.** A phone sheet with only a gesture to leave it is a
 *   trap for anyone who hasn't learnt the gesture yet.
 */
export default function MobileSearch({
  open,
  onClose,
  autoScan = false,
  collections,
  activeCollectionId,
  allVinilos,
  localVinilos,
  onSaveToList,
  onCreateList,
  readLibrary,
  onRemoveFromList,
  onUndoAdd,
  onJumpTo,
  initialQuery = "",
  initialMode = "vinyls",
}: {
  open: boolean;
  onClose: () => void;
  autoScan?: boolean;
  /** la frase con la que abrirse: volver de /entrar con `?buscar=` (F8) */
  initialQuery?: string;
  /** la pestaña con la que abrirse: «Buscar gente» llega a la suya */
  initialMode?: SearchMode;
  collections: Collection[];
  activeCollectionId: string;
  allVinilos: Vinyl[];
  localVinilos: Vinyl[];
  /** resuelve a si se ha guardado de verdad, cuando quien lo da lo sabe */
  onSaveToList: (v: Vinyl, listId: string, say?: SaySave) => Promise<boolean> | void;
  onCreateList: (name: string, visibility?: ListVisibility) => Promise<string>;
  /** la biblioteca con los racks ya leídos, para mirar antes de guardar */
  readLibrary: ReadLibrary;
  onRemoveFromList: (vinylId: string, listId: string) => void;
  /** «Deshacer» de un añadido: deja el disco donde estaba antes, sin alternar */
  onUndoAdd: (vinylId: string, listId: string, quiet?: boolean) => void;
  /** ya no lo usa el «Deshacer» (ver onUndoAdd); se acepta por compatibilidad */
  onDeleteVinyl?: (vinylId: string) => void;
  /** abre la pantalla del disco; `pick` despliega además la hoja de racks */
  onJumpTo: (v: Vinyl, pick?: boolean) => void;
}) {
  const toast = useToast();
  const scans = useCanScan();
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<SearchMode>("vinyls");
  const [targetId, setTargetId] = useState(activeCollectionId);
  const [picking, setPicking] = useState(false);
  const [scanning, setScanning] = useState(false);
  const byHand = useRef(false);
  /** a catalogue row opened to be read, not to be taken */
  const [looking, setLooking] = useState<DiscogsResult | null>(null);

  const search = useCatalogueSearch({ query: q, mode, localVinilos, allVinilos });
  const showSong = (query: string) => {
    setMode("vinyls");
    setQ(query);
  };
  const song = useSongSearch(open, q, showSong, search.searchNow);
  const listen = () => {
    // sin el teclado: la hoja y los resultados necesitan el sitio
    inputRef.current?.blur();
    void song.start();
  };
  const gate = useEntryGate();
  // sin cuenta, la estantería es de ejemplo: no hay nada «tuyo» que avisar
  const visitor = useIsVisitor();
  // escanear es para guardar
  const canScan = scans && !visitor;
  const owned = useMemo(
    () => indexOwned(open && !visitor ? collections : [], allVinilos),
    [open, visitor, collections, allVinilos],
  );
  /** la fila que se parece a algo tuyo, en espera de que decidas */
  const [asking, setAsking] = useState<{ item: DiscogsResult; wish: boolean } | null>(null);
  const askingMatch =
    asking &&
    seenFrom(findOwned(asking.item, owned), collections.find((c) => c.id === targetId));
  const { guard, saving: savingNow } = useSaveGuard(readLibrary, open);
  /** el catálogo tarda en contestar: al guardar se mira lo de ahora, no lo de antes */
  const latest = useRef(collections);
  latest.current = collections;
  const suggestions = useSearchSuggestions(open && mode !== "vinyls");
  const history = useRecentSearches(
    open,
    mode,
    q,
    mode === "vinyls"
      ? !search.pending && search.localResults.length + search.addable.length + search.artists.length > 0
      : !search.pending && (mode === "people" ? search.people : search.communityLists).length > 0,
  );

  useEffect(() => setTargetId(activeCollectionId), [activeCollectionId]);
  // «atrás» del sistema cierra el buscador, no la colección
  useBackToClose(open, onClose);
  // sin barra de pestañas debajo: el aviso baja a la zona segura
  useFullLayer(open);

  useEffect(() => {
    if (!open) {
      setQ("");
      setMode("vinyls");
      setScanning(false);
      // al volver a abrirlo, el buscador y no el disco de antes
      setLooking(null);
      setAsking(null);
      return;
    }
    if (autoScan) {
      setScanning(true);
      return;
    }
    if (initialQuery) setQ(initialQuery);
    setMode(initialMode);
    // the delay lets the sheet finish rising; focusing mid-animation on iOS
    // raises the keyboard against a moving target and the layout jumps
    const t = setTimeout(() => inputRef.current?.focus(), 320);
    return () => clearTimeout(t);
  }, [open, autoScan, initialQuery, initialMode]);

  if (!open) return null;

  const target = collections.find((c) => c.id === targetId);
  const wishlist = findWishlist(collections);
  /**
   * Guardarlo, o apuntarlo en deseos. Si se parece a algo tuyo, primero se
   * enseña; con `decided` ya se ha dicho «Añadir igualmente».
   */
  const add = (item: DiscogsResult, { wish = false, decided = false } = {}): Promise<Vinyl | null> => {
    if (gate(wish ? "apuntarlo en tus deseos" : "guardar este disco", { buscar: q }) || search.savedIn[`d${item.id}`]) return Promise.resolve(null);
    return guard(
      item,
      (wish ? wishlist?.id : targetId) ?? "",
      () => (wish ? wishCatalogue(item) : saveCatalogue(item)),
      decided ? undefined : () => setAsking({ item, wish }),
    );
  };
  /** el catálogo no ha podido contestar (429 o caído): no es «nada», es «no sé» */
  const catalogueFailed = search.degraded === "rate-limit" || search.degraded === "down";
  /* «Nada para…» solo cuando la frase se ha preguntado de verdad y ha vuelto
     vacía: ni en la espera, ni con dos letras sin «Buscar», ni con el catálogo
     sin contestar. */
  const nothing =
    mode === "vinyls" &&
    q.trim() &&
    !search.loading &&
    !search.pending &&
    !catalogueFailed &&
    search.localResults.length === 0 &&
    search.addable.length === 0;
  /** la pregunta está en camino y todavía no hay filas del catálogo */
  const waiting =
    mode === "vinyls" &&
    !search.belowMinimum &&
    (search.pending || search.loading) &&
    search.addable.length === 0;

  /** de una obra no se sabe la edición hasta tenerla delante: puede ser la tuya */
  const saveUnlessHeld = (r: DiscogsResult, vin: Vinyl, listId: string, saving: Saving) => {
    saving.held = visitor ? null : alreadyIn(vin.id, listId, latest.current);
    if (!saving.held) saving.done = onSaveToList(vin, listId, { onUndo: () => search.forgetSave(`d${r.id}`) });
  };
  const saidHeld = (r: DiscogsResult, saving: Saving) => {
    if (!saving.held) return false;
    search.forgetSave(`d${r.id}`);
    toast.show(`Ya está en ${saving.held.name}`);
    return true;
  };

  /** apuntar un disco que no tienes, sin meterlo en la colección */
  const wishCatalogue = async (r: DiscogsResult): Promise<null> => {
    const list = findWishlist(collections);
    if (!list) return null;
    const saving: Saving = {};
    const v = await search.addFromCatalogue(r, list.id, (vin, l) => saveUnlessHeld(r, vin, l, saving));
    if (!v) {
      toast.show("No se pudo apuntar ese disco.", { tone: "error" });
      return null;
    }
    if (saidHeld(r, saving)) return null;
    // si no se guardó, el aviso de error con «Reintentar» ya está en pantalla
    if ((await saving.done) === false) {
      search.forgetSave(`d${r.id}`);
      return null;
    }
    setLooking(null);
    return null;
  };

  const saveCatalogue = async (r: DiscogsResult): Promise<Vinyl | null> => {
    /* La promesa del guardado, cogida al vuelo: `addFromCatalogue` llama a
       `onSaveToList` sin esperarlo, y el aviso no puede salir antes de saber
       si se guardó. */
    const saving: Saving = {};
    const listId = targetId;
    const v = await search.addFromCatalogue(r, listId, (vin, l) => saveUnlessHeld(r, vin, l, saving));
    if (!v) {
      toast.show(search.lastError.current ?? "No se pudo añadir ese disco.", { tone: "error" });
      return null;
    }
    if (saidHeld(r, saving)) return null;
    if ((await saving.done) === false) {
      // el «+» vuelve a estar disponible: no se ha guardado
      search.forgetSave(`d${r.id}`);
      return null;
    }
    return v;
  };

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Buscar"
        className="fixed inset-0 z-[60] flex flex-col bg-surface"
      >
        {/* ------------------------------------------------------- the field */}
        <div
          className="shrink-0 border-b border-line px-4 pb-3"
          style={{ paddingTop: "calc(var(--safe-top) + 10px)" }}
        >
          <div className="flex items-center gap-3">
            {/* «Buscar» en el teclado busca ya, aunque sean dos letras («U2»):
                quien pulsa Intro ha terminado de escribir. Y baja el teclado,
                para que se vea lo que ha salido. */}
            <form
              role="search"
              className="relative flex-1"
              onSubmit={(e) => {
                e.preventDefault();
                search.searchNow();
                inputRef.current?.blur();
              }}
            >
              <span className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 text-content-faint">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
                  <circle cx="7" cy="7" r="4.8" stroke="currentColor" strokeWidth="1.3" />
                  <path d="M10.6 10.6 L14 14" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                </svg>
              </span>
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                type="search"
                enterKeyHint="search"
                autoCapitalize="none"
                autoCorrect="off"
                aria-label={ASK[mode]}
                placeholder={mode === "vinyls" ? "Un disco, tuyo o por añadir" : ASK[mode]}
                className="h-11 w-full bg-transparent pl-7 pr-10 text-body text-paper outline-none placeholder:text-content-faint"
              />
              {q && (
                <button
                  type="button"
                  aria-label="Borrar lo escrito"
                  onClick={() => {
                    setQ("");
                    inputRef.current?.focus();
                  }}
                  className="pressable hit absolute right-0 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center text-content-muted"
                >
                  <svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden>
                    <path d="M2 2 L12 12 M12 2 L2 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </button>
              )}
            </form>
            <button onClick={onClose} className="pressable hit shrink-0 py-2 text-body text-content-secondary">
              Cancelar
            </button>
          </div>

          <div className="mt-2.5">
            <Segmented
              size="sm"
              value={mode}
              onChange={setMode}
              segments={[
                { value: "vinyls", label: TABS.vinyls },
                { value: "people", label: TABS.people },
                { value: "racks", label: TABS.racks },
              ]}
            />
          </div>
        </div>

        {/* where saves are going — always visible, never a guess. Sin cuenta no
            se guarda en ningún sitio: la ventana de entrar lo dice al tocar */}
        {mode === "vinyls" && !visitor && (
          <button
            onClick={() => setPicking(true)}
            className="pressable flex shrink-0 items-center gap-2 border-b border-line px-4 py-2.5 text-left"
          >
            <span className="text-sub text-content-muted">Guardar en</span>
            <span className="min-w-0 flex-1 truncate text-sub font-medium text-paper">
              {target?.name ?? "Mi Colección"}
            </span>
            <span aria-hidden className="text-content-faint">
              Cambiar
            </span>
          </button>
        )}

        {/* ----------------------------------------------------- the results */}
        <div className="scroll-y flex-1 px-4" style={{ paddingBottom: "calc(var(--safe-bottom) + 24px)" }}>
          {mode === "vinyls" && !q.trim() && canScan && (
            <WayIn title="Escanear el código" note="Uno detrás de otro, sin salir de la cámara" onClick={() => setScanning(true)}>
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
                <path d="M4.6 4v10M7 4v10M9.6 4v10M13.4 4v10" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
            </WayIn>
          )}
          {mode === "vinyls" && !q.trim() && song.available && (
            <WayIn title="Buscar por sonido" note={LISTEN_HINT} onClick={listen}>
              <MicIcon />
            </WayIn>
          )}
          {mode === "vinyls" && song.heard && <HeardSong song={song.heard} onAgain={listen} />}

          {mode === "vinyls" && !q.trim() && !canScan && history.recents.length === 0 && (
            <p className="mt-6 text-sub text-content-muted">
              Escribe el título o el artista.{!visitor && " Si no lo tienes, aparecerá abajo para añadirlo."}
            </p>
          )}

          {!q.trim() && (
            <Recents
              className="pt-6"
              recents={history.recents}
              onPick={(r) => setQ(r.q)}
              onForget={history.forget}
              onClear={history.clear}
            />
          )}

          {nothing && (
            <div className="mt-5">
              <EmptyState
                compact
                title={`Nada para «${q}»`}
                body="Prueba con menos palabras, o solo con el artista."
                action={
                  song.widen
                    ? { label: `Ver discos de ${song.widen.artist}`, onClick: song.widen.search }
                    : canScan
                    ? { label: "Escanear el código", onClick: () => setScanning(true) }
                    : { label: "Borrar búsqueda", onClick: () => setQ("") }
                }
              />
            </div>
          )}

          {/* Dos letras («U2»): el catálogo no se pregunta solo, pero se le
              puede preguntar. Una fila en vez de un «nada» que no es verdad. */}
          {mode === "vinyls" && search.belowMinimum && (
            <button
              type="button"
              onClick={() => {
                search.searchNow();
                inputRef.current?.blur();
              }}
              className="pressable mt-3 flex w-full items-center gap-3 py-3 text-left"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-sm bg-fill-subtle text-content-secondary">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
                  <circle cx="7" cy="7" r="4.8" stroke="currentColor" strokeWidth="1.3" />
                  <path d="M10.6 10.6 L14 14" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                </svg>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body text-paper">Buscar «{q.trim()}»</span>
                <span className="block truncate text-sub text-content-muted">En el catálogo</span>
              </span>
              <Chevron />
            </button>
          )}

          {mode === "vinyls" && (
            <div className="px-4 pb-1 pt-3">
              <CatalogueNotice
                degraded={search.degraded}
                compact
                empty={search.addable.length === 0}
                onRetry={
                  catalogueFailed && search.addable.length === 0 && !search.loading
                    ? search.retry
                    : undefined
                }
              />
            </div>
          )}

          {/**
           * Artists come before records, and that is the point of them.
           *
           * Typing a name used to give you their releases one at a time, so
           * the question "what else has this person put out" had no row to
           * press. It is the first thing offered now — above your own records
           * — because when somebody types a name rather than a title, the
           * name is what they meant.
           */}
          {mode === "vinyls" && search.artists.length > 0 && (
            <>
              <Label>Artistas</Label>
              <ul className="divide-y divide-line">
                {search.artists.map((a) => (
                  <li key={a.slug}>
                    <LayerLink
                      href={`/artista/${a.slug}`}
                      known={{ name: a.name }}
                      onNavigate={onClose}
                      className="pressable flex items-center gap-3 py-3"
                    >
                      {search.artistPhotos[a.slug] ? (
                        <RetryImg
                          src={search.artistPhotos[a.slug]}
                          alt=""
                          className="h-11 w-11 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-fill-subtle text-content-muted">
                          <svg width="17" height="17" viewBox="0 0 20 20" fill="none" aria-hidden>
                            <circle cx="10" cy="10" r="7.6" stroke="currentColor" strokeWidth="1.3" />
                            <circle cx="10" cy="10" r="1.6" fill="currentColor" />
                          </svg>
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-body text-paper">{a.name}</span>
                        <span className="block truncate text-sub text-content-muted">
                          {a.records.length > 0
                            ? `${a.records.length} ${a.records.length === 1 ? "disco tuyo" : "discos tuyos"}`
                            : "Ver sus discos"}
                        </span>
                      </span>
                      <Chevron />
                    </LayerLink>
                  </li>
                ))}
              </ul>
            </>
          )}

          {mode === "vinyls" && search.localResults.length > 0 && (
            <>
              <Label>En tu colección</Label>
              <ul className="divide-y divide-line">
                {search.localResults.map((v) => (
                  <li key={v.id}>
                    <button
                      onClick={() => {
                        onJumpTo(v);
                        onClose();
                      }}
                      className="pressable flex w-full items-center gap-3 py-3 text-left"
                    >
                      <Thumb src={v.cover} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-body text-paper">{v.title}</span>
                        <span className="block truncate text-sub text-content-muted">
                          {[v.artist, v.year].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <Chevron />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          {waiting && (
            <p role="status" className="flex items-center gap-2.5 py-4 text-sub text-content-muted">
              <span
                aria-hidden
                className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-[1.6px] border-current border-t-transparent"
              />
              Buscando en el catálogo…
            </p>
          )}

          {mode === "vinyls" && search.addable.length > 0 && (
            <>
              <Label>Añadir a tu colección</Label>
              <ul className="divide-y divide-line">
                {search.addable.map((r) => {
                  const done = Boolean(search.savedIn[`d${r.id}`]);
                  const mine = done ? null : seenFrom(findOwned(r, owned), target);
                  return (
                    <li key={r.id} className="flex items-center gap-3 py-3">
                      {/* The row reads, the button keeps. Until now the "+"
                          was the only thing on this line, so the only way to
                          find out which pressing you were looking at was to
                          own it first. */}
                      <button
                        onClick={() => setLooking(r)}
                        className="pressable flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <Thumb src={r.thumb} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-body text-paper">{r.title}</span>
                          <span className="block truncate text-sub text-content-muted">
                            {[r.year, countryLabel(r.country), r.format?.join(", ")].filter(Boolean).join(" · ")}
                          </span>
                          {mine && (
                            <span className="line-clamp-2 break-words text-sub font-medium text-content">
                              {ownedLine(mine, r.isMaster)}
                            </span>
                          )}
                        </span>
                      </button>
                      <button
                        onClick={() => void add(r)}
                        aria-haspopup={asksFirst(mine, targetId) ? "dialog" : undefined}
                        disabled={search.adding === r.id || savingNow(r.id) || done || visitor}
                        aria-label={visitor ? `Guardar ${r.title}` : `Añadir ${r.title} a ${target?.name ?? "mi colección"}`}
                        className={`pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-full border ${
                          done ? "border-line text-success" : "border-line-strong text-paper disabled:opacity-40"
                        }`}
                      >
                        {done ? (
                          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
                            <path d="M2.5 7.5 L5.5 10.5 L11.5 3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        ) : search.adding === r.id || savingNow(r.id) ? (
                          <span className="h-3.5 w-3.5 animate-spin rounded-full border-[1.6px] border-current border-t-transparent" />
                        ) : (
                          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
                            <path d="M7 2 V12 M2 7 H12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                          </svg>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {mode !== "vinyls" && (
            <PeopleAndRacks
              tab={mode}
              onTab={setMode}
              query={q}
              people={search.people}
              racks={search.communityLists}
              loading={search.loading || search.pending}
              failed={search.peopleFailed}
              onRetry={search.retryPeople}
              suggestions={suggestions}
              onLeave={onClose}
            />
          )}
        </div>
        {/* lo que suena sigue a mano: esta pantalla tapa la barra de siempre */}
        <PlayerBar className="relative shrink-0" style={{ paddingBottom: "var(--safe-bottom)" }} />
      </div>

      {/* changing the destination: a sheet over the search, which stays put */}
      <Sheet open={picking} onClose={() => setPicking(false)} title="Guardar en" size="auto" width={380}>
        <div className="flex flex-col gap-1 px-3 py-3">
          {collections.map((c) => (
            <RackRow
              key={c.id}
              rack={rackOfCollection(c, (id) => allVinilos.find((v) => v.id === id)?.cover ?? null, {
                note: c.id === targetId ? "aquí ahora" : undefined,
              })}
              active={c.id === targetId}
              onClick={() => {
                setTargetId(c.id);
                setPicking(false);
              }}
            />
          ))}
          <NewRackRow
            hint="Y guardar aquí lo que encuentres"
            askWho
            onCreate={async (name, visibility) => {
              const id = await onCreateList(name, visibility);
              setTargetId(id);
              setPicking(false);
            }}
          />
        </div>
      </Sheet>

      <SongSheet search={song} buscar={q} />

      <OwnedSheet
        match={askingMatch}
        item={asking?.item ?? null}
        onClose={() => setAsking(null)}
        adding
        onAdd={
          asking && askingMatch && addsSomething(askingMatch, asking.wish ? wishlist : target)
            ? () => {
                const { item, wish } = asking;
                setAsking(null);
                // desde la ficha, después de guardar se va al disco, como siempre
                const fromSheet = looking?.id === item.id;
                void add(item, { wish, decided: true }).then((v) => {
                  if (!v || !fromSheet) return;
                  setLooking(null);
                  onJumpTo(v, true);
                  onClose();
                });
              }
            : undefined
        }
      />

      <CatalogueSheet
        item={looking}
        onClose={() => setLooking(null)}
        targetName={target?.name ?? "Mi Colección"}
        buscar={q}
        saved={Boolean(looking && search.savedIn[`d${looking.id}`])}
        busy={Boolean(looking) && (search.adding === looking?.id || savingNow(looking?.id))}
        onSave={() => (looking ? add(looking) : null)}
        onSaved={(v) => {
          onJumpTo(v, true);
          onClose();
        }}
        onWish={() => looking && void add(looking, { wish: true })}
        collections={collections}
        coverOf={(id) => allVinilos.find((v) => v.id === id)?.cover ?? null}
        onAddToList={(listId, v) => onSaveToList(v, listId)}
        onRemoveFromList={(listId, v) => onRemoveFromList(v.id, listId)}
      />

      <BarcodeScanner
        open={scanning}
        onClose={() => {
          setScanning(false);
          // «Buscar a mano»: el código ya está en el campo, aquí se sigue
          if (byHand.current) return void (byHand.current = false);
          // arriving straight into the camera and closing it means you are done,
          // not that you wanted a text field you never asked for
          if (autoScan) onClose();
        }}
        collections={collections}
        targetId={targetId}
        onTargetChange={setTargetId}
        onCreateList={onCreateList}
        allVinilos={allVinilos}
        onSaveToList={onSaveToList}
        onUndoAdd={onUndoAdd}
        onSearchManually={(query) => {
          byHand.current = true;
          setScanning(false);
          setMode("vinyls");
          setQ(query);
          setTimeout(() => inputRef.current?.focus(), 60);
        }}
      />
    </>
  );
}

/** otra forma de llegar a un disco sin escribir */
function WayIn({
  title,
  note,
  onClick,
  children,
}: {
  title: string;
  note: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className="pressable mt-4 flex w-full items-center gap-3.5 rounded-control border border-dashed border-line-strong px-4 py-4 text-left"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm border border-line-strong text-paper">
        {children}
      </span>
      <span className="min-w-0">
        <span className="block text-body font-medium text-paper">{title}</span>
        <span className="mt-0.5 block text-sub text-content-muted">{note}</span>
      </span>
    </button>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <p className="pb-1.5 pt-6 label text-content-muted">{children}</p>
  );
}

function Thumb({ src }: { src?: string | null }) {
  return (
    <span className="h-12 w-12 shrink-0 overflow-hidden rounded-sm bg-fill-subtle">
      {src && (
        <RetryImg src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
      )}
    </span>
  );
}
