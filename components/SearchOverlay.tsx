"use client";

import type { SaySave } from "@/hooks/useLibrary";
import { stepsIn } from "@/lib/steps";
import { useRecordLayer } from "@/lib/record-layer";
import type { ListVisibility } from "@/lib/data/types";
import { countryLabel, genreLabel } from "@/lib/doors";
import { addsSomething, alreadyIn, findOwned, indexOwned, ownedLine, seenFrom } from "@/lib/owned";
import LayerLink from "@/components/ui/LayerLink";
import { Chevron } from "@/components/community/RackRow";
import PeopleAndRacks, { ASK, TABS } from "@/components/search/PeopleAndRacks";
import Recents from "@/components/search/Recents";
import { useBackToClose } from "@/hooks/useBackToClose";
import { useDevice } from "@/hooks/useDevice";
import { useRecentSearches } from "@/hooks/useRecentSearches";
import { useSearchSuggestions } from "@/hooks/useSearchSuggestions";
import type { SearchMode } from "@/lib/search-door";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Vinyl } from "@/lib/types";
import type { Collection } from "@/lib/collections";
import { DestinationBar, RowSave } from "./SaveToList";
import CloseButton from "./ui/CloseButton";
import RackMark from "./ui/RackMark";
import BarcodeScanner, { BarcodeIcon, useCanScan } from "./BarcodeScanner";
import CatalogueSheet from "./CatalogueSheet";
import CatalogueNotice from "./ui/CatalogueNotice";
import OwnedSheet from "./OwnedSheet";
import { HeardSong, LISTEN_HINT, MicIcon, SongSheet, useSongSearch } from "./SongSearch";
import { useToast } from "@/components/ui/Toast";
import { useCatalogueSearch, type DiscogsResult as SearchResult } from "@/hooks/useCatalogueSearch";
import { useEntryGate, useIsVisitor } from "@/hooks/useSession";
import { useSaveGuard, type ReadLibrary } from "@/hooks/useSaveGuard";

import { takeTyping } from "@/lib/type-ahead";
import RetryImg from "@/components/ui/RetryImg";
import Tooltip from "@/components/ui/Tooltip";

type Props = {
  open: boolean;
  onClose: () => void;
  /** put a record (new or already in the library) into a list */
  onSaveToList: (v: Vinyl, listId: string, say?: SaySave) => Promise<boolean> | void;
  onCreateList: (name: string, visibility?: ListVisibility) => Promise<string>;
  /** la biblioteca con los racks ya leídos, para mirar antes de guardar */
  readLibrary: ReadLibrary;
  onRemoveFromList?: (vinylId: string, listId: string) => void;
  /** «Deshacer» de un añadido: deja el disco donde estaba antes, sin alternar */
  onUndoAdd: (vinylId: string, listId: string, quiet?: boolean) => void;
  /** ya no lo usa el «Deshacer» (ver onUndoAdd); se acepta por compatibilidad */
  onDeleteVinyl?: (vinylId: string) => void;
  collections: Collection[];
  activeCollectionId: string;
  allVinilos: Vinyl[];
  localVinilos: Vinyl[];
  /** abre la pantalla del disco; `pick` despliega además la hoja de racks */
  onJumpTo: (v: Vinyl, pick?: boolean) => void;
  /** open straight into the camera — the shelf offers scanning as its own act */
  autoScan?: boolean;
  /** la frase con la que abrirse: volver de /entrar con `?buscar=` (F8) */
  initialQuery?: string;
  /** la pestaña con la que abrirse: «Buscar gente» llega a la suya */
  initialMode?: SearchMode;
};

/** lo que se lee de una fila; el fondo y el foco los pone la fila entera */
const ROW_MAIN = "flex min-w-0 flex-1 items-center gap-3 p-2 text-left focus-visible:outline-none";

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="label px-2 pb-2 pt-5 text-content-muted">
      {children}
    </div>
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
      className="group flex w-full items-center gap-3 rounded-control p-2 text-left transition-colors duration-fast hover:bg-fill focus-visible:bg-fill"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center border border-line text-content-secondary transition-colors group-hover:text-paper">
        {children}
      </span>
      <span className="min-w-0">
        <span className="block text-sub text-paper">{title}</span>
        <span className="mt-0.5 block text-caption text-content-muted">{note}</span>
      </span>
    </button>
  );
}

export default function SearchOverlay({
  open,
  onClose,
  onSaveToList,
  onCreateList,
  readLibrary,
  onUndoAdd,
  collections,
  activeCollectionId,
  allVinilos,
  localVinilos,
  onJumpTo,
  autoScan = false,
  initialQuery = "",
  initialMode = "vinyls",
}: Props) {
  // the chosen destination sticks between saves, like a pinboard would
  const [targetId, setTargetId] = useState(activeCollectionId);
  useEffect(() => setTargetId(activeCollectionId), [activeCollectionId]);
  useRecordLayer(open);
  const [mode, setMode] = useState<SearchMode>("vinyls");
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // The searching itself is shared with the phone screen: same two sources,
  // same undo bookkeeping. Only the body around it differs.
  const {
    localResults,
    artists,
    artistPhotos,
    addable,
    degraded,
    people,
    communityLists,
    peopleFailed,
    retryPeople,
    retry: retryCatalogue,
    lastError,
    loading,
    adding,
    savedIn,
    searchNow,
    addFromCatalogue,
    noteSave,
    forgetSave,
    pending,
    belowMinimum,
  } = useCatalogueSearch({ query: q, mode, localVinilos, allVinilos });
  // «atrás» cierra el buscador, no la pantalla de debajo
  useBackToClose(open, onClose);
  const { touch } = useDevice();
  const coverOf = (id: string) => allVinilos.find((v) => v.id === id)?.cover ?? null;
  const suggestions = useSearchSuggestions(open && mode !== "vinyls");
  const history = useRecentSearches(
    open,
    mode,
    q,
    mode === "vinyls"
      ? !pending && localResults.length + addable.length + artists.length > 0
      : !pending && (mode === "people" ? people : communityLists).length > 0,
  );
  const showSong = (query: string) => {
    setMode("vinyls");
    setQ(query);
    // o el foco volvería al micro, y el siguiente Intro escucharía otra vez
    inputRef.current?.focus();
  };
  const song = useSongSearch(open, q, showSong, searchNow);
  const [scanning, setScanning] = useState(false);
  const scans = useCanScan();
  /** a catalogue row opened to be read, not to be taken */
  const [looking, setLooking] = useState<SearchResult | null>(null);
  /** la fila que se parece a algo tuyo, en espera de que decidas */
  const [asking, setAsking] = useState<{ item: SearchResult; listId: string } | null>(null);

  const openScanner = () => {
    setMode("vinyls");
    setScanning(true);
  };

  useEffect(() => {
    if (open && autoScan) {
      setScanning(true);
    } else if (open) {
      if (initialQuery) setQ(initialQuery);
      setMode(initialMode);
      const held = takeTyping();
      if (held) setQ((q) => q + held);
      // sin esperar: quien abre escribiendo ya va por la segunda letra
      inputRef.current?.focus();
    } else {
      // clearing the query is enough: the hook derives every result set from
      // it, so there is nothing else left holding yesterday's search
      setQ("");
      setMode("vinyls");
      setScanning(false);
      // al volver a abrirlo, el buscador y no el disco de antes
      setLooking(null);
      setAsking(null);
    }
  }, [open, autoScan, initialQuery, initialMode]);

  // Saving keeps the search open on purpose: adding several records in a row
  // is the common case, and a closing overlay would punish it.
  // sin cuenta, cualquier «añadir» de aquí lleva a entrar (ver useEntryGate)
  const gate = useEntryGate();
  const toast = useToast();
  // sin cuenta, la estantería es de ejemplo: no hay nada «tuyo» que avisar
  const visitor = useIsVisitor();
  // escanear es para guardar
  const canScan = scans && !visitor;
  const owned = useMemo(
    () => indexOwned(open && !visitor ? collections : [], allVinilos),
    [open, visitor, collections, allVinilos],
  );
  const { guard, saving: savingNow } = useSaveGuard(readLibrary, open);
  /** el catálogo tarda en contestar: al guardar se mira lo de ahora, no lo de antes */
  const latest = useRef(collections);
  latest.current = collections;
  const listOf = (id?: string) => collections.find((c) => c.id === id);
  const askingMatch = asking && seenFrom(findOwned(asking.item, owned), listOf(asking.listId));

  const save = async (r: SearchResult, listId: string): Promise<Vinyl | null> => {
    const saving: { done?: Promise<boolean> | void; held?: Collection | null } = {};
    const v = await addFromCatalogue(r, listId, (vin, l) => {
      // de una obra no se sabe la edición hasta tenerla delante: puede ser la tuya
      saving.held = alreadyIn(vin.id, l, latest.current);
      if (!saving.held) saving.done = onSaveToList(vin, l, { onUndo: () => forgetSave(`d${r.id}`) });
    });
    if (!v) {
      toast.show(lastError.current ?? "No se pudo añadir ese disco.", { tone: "error" });
      return null;
    }
    if (saving.held) {
      forgetSave(`d${r.id}`);
      toast.show(`Ya está en ${saving.held.name}`);
      return null;
    }
    // si no se guardó, el aviso con «Reintentar» ya está en pantalla
    if ((await saving.done) === false) {
      forgetSave(`d${r.id}`);
      return null;
    }
    return v;
  };

  /** si se parece a algo tuyo, primero se enseña; si no, se guarda */
  const add = (r: SearchResult, listId: string): Promise<Vinyl | null> => {
    if (gate("guardar este disco", { buscar: q })) return Promise.resolve(null);
    if (savedIn[`d${r.id}`]) return Promise.resolve(null);
    return guard(r, listId, () => save(r, listId), () => setAsking({ item: r, listId }));
  };

  // one cursor over the visible list: ↑↓ to move, ↵ to act on it
  const [cursor, setCursor] = useState(0);
  useEffect(() => setCursor(0), [q, mode]);
  // one cursor walks both sections in reading order
  const rows: Array<{ kind: "local"; v: Vinyl } | { kind: "add"; r: SearchResult }> = [
    ...localResults.map((v) => ({ kind: "local" as const, v })),
    ...addable.map((r) => ({ kind: "add" as const, r })),
  ];
  const rowCount = rows.length;
  /**
   * La fila marcada, entera: una sola superficie para el ratón, las flechas y
   * el tabulador. Con el desplegable de racks abierto se queda en la suya
   * aunque el ratón cruce otra para llegar a él.
   */
  const lit = (i: number) => ({
    onMouseEnter: () => !document.querySelector("[data-picker]") && setCursor(i),
    onFocus: () => setCursor(i),
    className: `flex items-center gap-3 rounded-control pr-2 transition-colors duration-fast has-[[data-main]:focus-visible]:outline has-[[data-main]:focus-visible]:outline-2 has-[[data-main]:focus-visible]:-outline-offset-2 has-[[data-main]:focus-visible]:outline-line-focus ${
      cursor === i ? "bg-fill" : ""
    }`,
  });
  useEffect(() => {
    if (!open || scanning) return;
    const onKey = (e: KeyboardEvent) => {
      // con la ficha de un disco encima, las teclas son suyas
      if (document.body.dataset.sheetOpen) return;
      const on = e.target instanceof Element ? e.target : null;
      // y con el desplegable de racks abierto, del desplegable
      if (on?.closest("[data-picker]")) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (rowCount === 0) return;
        e.preventDefault();
        // las flechas vuelven a la lista: el siguiente Intro es de la fila
        inputRef.current?.focus();
        setCursor((i) => {
          const next = e.key === "ArrowDown" ? i + 1 : i - 1;
          return Math.max(0, Math.min(rowCount - 1, next));
        });
      } else if (e.key === "Enter") {
        // solo desde el campo: al guardar con el botón de una fila, ese botón
        // desaparece, el foco se pierde y otro Intro guardaba la fila marcada
        if (on !== inputRef.current) return;
        e.preventDefault();
        if (e.repeat) return;
        const row = rows[cursor];
        if (row?.kind === "local") {
          onJumpTo(row.v);
          onClose();
        } else if (row && !pending) {
          // se enseña, no se guarda: quien escribe y pulsa Intro está
          // buscando, y se encontraba el primer disco metido en su colección
          setLooking(row.r);
        } else {
          // aún no hay respuesta a esta frase (o son dos letras, «U2»): ya
          searchNow();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // keep the cursor row in view
  useEffect(() => {
    document
      .querySelector(`[data-row="${cursor}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  const listsHolding = (vinylId: string) =>
    collections.filter((c) => c.vinylIds.includes(vinylId)).map((c) => c.id);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // con una hoja encima (un disco del catálogo), Escape es de la hoja
      if (document.body.dataset.sheetOpen) return;
      if (open && !scanning && e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, scanning]);

  /**
   * Con el buscador abierto, lo de detrás está quieto.
   *
   * La marca en <body> es la que mira la estantería, que escucha la rueda y
   * las flechas de toda la ventana. Y la rueda fuera de la lista (o de lado,
   * que la lista no tiene) no hace nada: sin esto el navegador la tomaría por
   * «página anterior».
   */
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = rootRef.current;
    if (!open || !root) return;
    document.body.dataset.searchOpen = "1";
    const onWheel = (e: WheelEvent) => {
      const on = e.target as Element;
      // ctrl + rueda es el zoom del navegador; el escáner lleva lo suyo
      const dialog = on.closest('[role="dialog"]');
      if (e.ctrlKey || (dialog && dialog !== root)) return;
      const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (sideways || !on.closest("[data-scrollable]")) e.preventDefault();
    };
    root.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      delete document.body.dataset.searchOpen;
      root.removeEventListener("wheel", onWheel);
    };
  }, [open]);

  if (!open) return null;

  return (
    /**
     * The room behind the search, put properly out of focus.
     *
     * 70% black with a 4px blur left the shelf legible enough to keep reading
     * — so the palette floated on top of a scene that was still competing with
     * it. This is a modal: the point is that everything else stops. Darker,
     * and blurred far enough that the covers become colour rather than
     * pictures, which is what tells you the shelf is still there without
     * asking you to look at it.
     */
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="Buscar"
      className="fixed inset-0 z-50 flex items-start justify-center bg-ink/85 pt-[12vh] backdrop-blur-2xl"
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden />
      <div className="relative w-full max-w-[640px] mx-6">
        {/* mode tabs */}
        <div className="flex items-center gap-5 mb-1">
          {(["vinyls", "people", "racks"] as const).map((m) => (
            <button
              key={m}
              aria-pressed={mode === m}
              onClick={() => {
                setMode(m);
                inputRef.current?.focus();
              }}
              className={`label py-2 transition relative ${
                mode === m ? "text-paper" : "text-paper/50 hover:text-paper/70"
              }`}
            >
              {TABS[m]}
              {mode === m && (
                <span className="absolute left-0 right-0 -bottom-px h-px bg-paper" />
              )}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 border-b border-paper/20">
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label={ASK[mode]}
            placeholder={
              mode === "vinyls" ? "Buscar un disco, tuyo o por añadir…" : `${ASK[mode]}…`
            }
            className="flex-1 bg-transparent py-4 text-[18px] text-paper outline-none placeholder:text-content-muted"
          />
          {canScan && mode === "vinyls" && (
            <Tooltip label="Escanear el código de barras">
              <button
                onClick={openScanner}
                aria-label="Escanear el código de barras"
                className="flex h-9 w-9 items-center justify-center text-paper/50 transition hover:text-paper"
              >
                <BarcodeIcon />
              </button>
            </Tooltip>
          )}
          {song.available && mode === "vinyls" && (
            <Tooltip label="Buscar por sonido">
              <button
                onClick={() => void song.start()}
                aria-label="Buscar por sonido"
                className="flex h-9 w-9 items-center justify-center text-paper/50 transition hover:text-paper"
              >
                <MicIcon />
              </button>
            </Tooltip>
          )}
          {/* también es un botón: en una tableta no hay tecla Esc */}
          {touch ? (
            <CloseButton onClick={onClose} label="Cerrar el buscador" className="-mr-[11px]" />
          ) : (
            <button type="button" onClick={onClose} aria-label="Cerrar el buscador" className="hit group shrink-0">
              <kbd className="mono inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-[3px] border border-paper/20 px-1.5 text-[12px] text-paper/50 transition-colors group-hover:border-paper/40 group-hover:text-paper">
                Esc
              </kbd>
            </button>
          )}
        </div>
        {/* one destination for everything you save here; sin cuenta no hay ninguno */}
        <div className={`mt-3 ${mode === "vinyls" && !visitor ? "" : "hidden"}`}>
          <DestinationBar
            collections={collections}
            targetId={targetId}
            onTargetChange={setTargetId}
            onCreateList={onCreateList}
            coverOf={coverOf}
          />
        </div>

        <div data-scrollable className="mt-3 max-h-[60vh] overflow-y-auto overscroll-contain">
          {mode === "vinyls" && !q.trim() && canScan && (
            <WayIn title="Escanear el código de barras" note="Uno detrás de otro, sin salir de la cámara" onClick={openScanner}>
              <svg width="15" height="15" viewBox="0 0 18 18" fill="none" aria-hidden>
                <path d="M4.6 4v10M7 4v10M9.6 4v10M13.4 4v10" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
              </svg>
            </WayIn>
          )}
          {mode === "vinyls" && !q.trim() && song.available && (
            <WayIn title="Buscar por sonido" note={LISTEN_HINT} onClick={() => void song.start()}>
              <MicIcon size={15} />
            </WayIn>
          )}
          {!q.trim() && (
            <Recents
              className={mode === "vinyls" ? "px-2 pb-2 pt-6" : "px-2 pb-1 pt-3"}
              recents={history.recents}
              onPick={(r) => {
                setQ(r.q);
                inputRef.current?.focus();
              }}
              onForget={history.forget}
              onClear={history.clear}
            />
          )}
          {mode === "vinyls" && song.heard && <HeardSong song={song.heard} />}
          {mode === "vinyls" && (
            <div className="px-2 pb-1 pt-2">
              <CatalogueNotice
                degraded={degraded}
                compact
                empty={addable.length === 0}
                onRetry={
                  (degraded === "down" || degraded === "rate-limit") && addable.length === 0 && !loading
                    ? retryCatalogue
                    : undefined
                }
              />
            </div>
          )}
          {mode === "vinyls" && !belowMinimum && (loading || pending) && rowCount === 0 && (
            <div role="status" className="px-2 py-3 text-sm text-paper/50">
              Buscando…
            </div>
          )}
          {/* dos letras («U2»): el catálogo no se pregunta solo, pero se puede */}
          {mode === "vinyls" && belowMinimum && (
            <button
              type="button"
              onClick={() => {
                searchNow();
                inputRef.current?.focus();
              }}
              className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-3 text-left text-body text-paper transition-colors duration-fast hover:bg-fill-subtle"
            >
              Buscar «{q.trim()}» en el catálogo
              {!touch && <span className="text-caption text-content-muted">Intro</span>}
            </button>
          )}
          {/* con el catálogo sin contestar no es «sin resultados»: lo dice el aviso de arriba */}
          {mode === "vinyls" && !loading && !pending && rowCount === 0 && q.trim() && degraded !== "down" && degraded !== "rate-limit" && (
            <div className="px-2 py-3 text-sm text-paper/50">
              Nada para «{q.trim()}». Prueba con menos palabras, o solo con el artista
              {!song.widen && "."}
              {song.widen && (
                <>
                  .{" "}
                  <button
                    type="button"
                    onClick={song.widen.search}
                    className="hit text-paper underline underline-offset-4"
                  >
                    Ver discos de {song.widen.artist}
                  </button>
                </>
              )}
            </div>
          )}

          {mode !== "vinyls" && (
            <div className="px-2">
              <PeopleAndRacks
                tab={mode}
                onTab={setMode}
                query={q}
                people={people}
                racks={communityLists}
                loading={loading || pending}
                failed={peopleFailed}
                onRetry={retryPeople}
                suggestions={suggestions}
                onLeave={onClose}
              />
            </div>
          )}

          {/* Artists first when somebody typed a name: the question behind a
              name is "what else", and that had no row to press until now. */}
          {mode === "vinyls" && artists.length > 0 && (
            <>
              <SectionLabel>Artistas</SectionLabel>
              <ul>
                {artists.map((a) => (
                  <li key={a.slug}>
                    <LayerLink
                      href={`/artista/${a.slug}`}
                      known={{ name: a.name }}
                      onNavigate={onClose}
                      className="flex items-center gap-3 rounded-control p-2 transition-colors duration-fast hover:bg-fill-subtle focus-visible:!outline-offset-[-2px]"
                    >
                      {artistPhotos[a.slug] ? (
                        <RetryImg
                          src={artistPhotos[a.slug]}
                          alt=""
                          className="h-11 w-11 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-paper/[0.06] text-paper/50">
                          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden>
                            <circle cx="10" cy="10" r="7.6" stroke="currentColor" strokeWidth="1.3" />
                            <circle cx="10" cy="10" r="1.6" fill="currentColor" />
                          </svg>
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sub text-paper">{a.name}</span>
                        <span className="block truncate text-caption text-content-muted">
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

          {/* What you already own comes first, and only says so when there is
              something to separate it from. */}
          {mode === "vinyls" && localResults.length > 0 && (
            <>
            <SectionLabel>En tu colección</SectionLabel>
            <ul>
              {localResults.map((v, i) => (
                <li
                  key={v.id}
                  data-row={i}
                  {...lit(i)}
                >
                  <button
                    onClick={() => {
                      onJumpTo(v);
                      onClose();
                    }}
                    data-main
                    className={ROW_MAIN}
                  >
                    {v.cover ? (
                      <RetryImg src={v.cover} alt="" className="h-11 w-11 shrink-0 rounded-sleeve object-cover" />
                    ) : (
                      <RackMark size={44} />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sub text-paper">{v.title}</div>
                      <div className="mt-0.5 truncate text-caption text-content-muted">
                        {[v.artist, v.year, genreLabel(v.genre)].filter(Boolean).join(" · ")}
                      </div>
                    </div>
                  </button>
                  <RowSave
                    collections={collections}
                    targetId={targetId}
                    onTargetChange={setTargetId}
                    onCreateList={onCreateList}
                    coverOf={coverOf}
                    containedIn={listsHolding(v.id)}
                    savedIn={savedIn[v.id]?.listId ?? null}
                    onSave={(listId: string) => {
                      onSaveToList(v, listId, { onUndo: () => forgetSave(v.id) });
                      noteSave(v.id, { listId, vinylId: v.id, wasNew: false });
                    }}
                    onUndo={(listId: string) => {
                      onUndoAdd(v.id, listId);
                      forgetSave(v.id);
                    }}
                  />
                </li>
              ))}
            </ul>
            </>
          )}

          {/* everything else the world has, offered underneath */}
          {mode === "vinyls" && localResults.length > 0 && addable.length > 0 && (
            <SectionLabel>Añadir a tu colección</SectionLabel>
          )}
          {mode === "vinyls" && localResults.length > 0 && loading && addable.length === 0 && (
            <div className="px-2 py-3 text-sm text-paper/50">Buscando más…</div>
          )}
          <ul className={mode === "vinyls" ? "" : "hidden"}>
            {addable.map((r, i) => {
              // a record already in the library keeps its identity, so the
              // control can tell you which lists already hold it
              const known = visitor ? undefined : allVinilos.find((v) => v.discogsId === r.id);
              // con el disco ya en el destino, el control de la derecha dice «Guardado»
              const told = savedIn[`d${r.id}`] || (known && listOf(targetId)?.vinylIds.includes(known.id));
              const mine = told ? null : seenFrom(findOwned(r, owned), listOf(targetId));
              return (
                <li
                  key={r.id}
                  data-row={localResults.length + i}
                  {...lit(localResults.length + i)}
                >
                  {/* The row reads, the control on the right keeps. Saving
                      was the only thing this line could do, so the only way to
                      find out which pressing you had found was to own it. */}
                  <button
                    onClick={() => setLooking(r)}
                    data-main
                    className={ROW_MAIN}
                  >
                    {r.thumb ? (
                      <RetryImg src={r.thumb} alt="" className="h-11 w-11 shrink-0 rounded-sleeve object-cover" />
                    ) : (
                      <RackMark size={44} />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sub text-paper">{r.title}</div>
                      <div className="mt-0.5 truncate text-caption text-content-muted">
                        {[r.year, countryLabel(r.country), r.label, r.format?.join(", ")]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                      {mine && (
                        <div className="mt-0.5 truncate text-caption font-medium text-paper">
                          {ownedLine(mine, r.isMaster)}
                        </div>
                      )}
                    </div>
                  </button>
                  <RowSave
                    collections={collections}
                    targetId={targetId}
                    onTargetChange={setTargetId}
                    onCreateList={onCreateList}
                    coverOf={coverOf}
                    containedIn={known ? listsHolding(known.id) : []}
                    savedIn={savedIn[`d${r.id}`]?.listId ?? null}
                    busy={adding === r.id || savingNow(r.id)}
                    onSave={(listId: string) => add(r, listId)}
                    onUndo={(listId: string) => {
                      const saved = savedIn[`d${r.id}`];
                      // quien lo deshace sabe dónde estaba: nuevo → fuera de la
                      // biblioteca; de deseos → a deseos; si no, fuera del rack
                      if (saved) onUndoAdd(saved.vinylId, listId);
                      forgetSave(`d${r.id}`);
                    }}
                  />
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <CatalogueSheet
        item={looking}
        steps={stepsIn(addable, looking?.id, setLooking)}
        onClose={() => setLooking(null)}
        targetName={collections.find((c) => c.id === targetId)?.name ?? "Mi Colección"}
        buscar={q}
        saved={Boolean(looking && savedIn[`d${looking.id}`])}
        busy={Boolean(looking) && (adding === looking?.id || savingNow(looking?.id))}
        onSave={() => (looking ? add(looking, targetId) : null)}
        onSaved={(v) => {
          onJumpTo(v, true);
          onClose();
        }}
      />

      <SongSheet search={song} buscar={q} />

      <OwnedSheet
        match={askingMatch}
        item={asking?.item ?? null}
        onClose={() => setAsking(null)}
        adding
        onAdd={
          asking && askingMatch && addsSomething(askingMatch, listOf(asking.listId))
            ? () => {
                const { item, listId } = asking;
                setAsking(null);
                // desde la ficha, después de guardar se va al disco, como siempre
                const fromSheet = looking?.id === item.id;
                void guard(item, listId, () => save(item, listId)).then((v) => {
                  if (!v || !fromSheet) return;
                  setLooking(null);
                  onJumpTo(v, true);
                  onClose();
                });
              }
            : undefined
        }
      />

      <BarcodeScanner
        open={scanning}
        onClose={() => setScanning(false)}
        collections={collections}
        targetId={targetId}
        onTargetChange={setTargetId}
        onCreateList={onCreateList}
        allVinilos={allVinilos}
        onSaveToList={onSaveToList}
        onUndoAdd={onUndoAdd}
        onSearchManually={(query) => {
          setMode("vinyls");
          setQ(query);
          setTimeout(() => inputRef.current?.focus(), 50);
        }}
      />
    </div>
  );
}
