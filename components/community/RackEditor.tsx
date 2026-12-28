"use client";

import { useMemo, useState } from "react";
import { AUDIENCE_HELP, audiences } from "@/components/community/RackAudience";
import { SLIM } from "@/components/community/RackRow";
import Confirm from "@/components/ui/Confirm";
import PanelHead from "@/components/ui/PanelHead";
import RetryImg from "@/components/ui/RetryImg";
import Select from "@/components/ui/Select";
import { RACK_NAME_MAX, SORT_OPTIONS, sortedVinylIds, type Collection, type SortMode } from "@/lib/collections";
import { coverFor } from "@/lib/cover";
import type { ListVisibility } from "@/lib/data/types";
import { genreLabel } from "@/lib/doors";
import type { Vinyl } from "@/lib/types";

const plain = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/**
 * Editar un rack, en la columna.
 *
 * De arriba abajo: cómo se llama y sus tres puntos, quién lo ve y con quién, lo
 * que hay dentro con su orden, y lo tuyo que se puede añadir. Todo cae en los
 * mismos dos ejes: a la izquierda las palabras, a la derecha lo que se cambia.
 * Buscar uno que no tienes va al pie, siempre a la vista.
 */
export default function RackEditor({
  rack,
  allVinilos,
  mine,
  born,
  preview,
  visibility,
  ownLink,
  people,
  menu,
  onPeople,
  onSetVisibility,
  onRename,
  onToggleVinyl,
  onDeleteVinyl,
  onSetSort,
  onReorder,
  onSearch,
}: {
  rack: Collection;
  allVinilos: Vinyl[];
  mine: Vinyl[];
  /** se acaba de crear */
  born: boolean;
  preview: boolean;
  visibility: ListVisibility;
  /** se comparte con un enlace propio (los deseos) */
  ownLink: boolean;
  /** las caras de con quién se comparte, si hay alguien */
  people?: React.ReactNode;
  /** los tres puntos */
  menu: React.ReactNode;
  onPeople: () => void;
  onSetVisibility: (visibility: ListVisibility) => void;
  onRename: (name: string) => void;
  onToggleVinyl: (vinylId: string) => void;
  onDeleteVinyl: (vinylId: string) => void;
  onSetSort: (sortBy: SortMode) => void;
  onReorder: (from: number, to: number) => void;
  onSearch: (query: string) => void;
}) {
  const primary = (rack.kind ?? "custom") !== "custom";
  /** sacar un disco de la colección es eliminarlo de todas partes */
  const isLibrary = rack.kind === "collection";
  const sortBy = rack.sortBy ?? "custom";
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [leaving, setLeaving] = useState<Vinyl | null>(null);
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("");

  const inside = useMemo(() => {
    const byId = new Map(allVinilos.map((v) => [v.id, v]));
    return sortedVinylIds(rack, allVinilos)
      .map((id) => byId.get(id))
      .filter((v): v is Vinyl => !!v);
  }, [rack, allVinilos]);

  /* A los deseos no se añade desde lo que ya tienes: pasar un disco a deseos lo
     saca de la colección y de tus racks, y aquí era un «+» sin preguntar. */
  const outside = useMemo(() => {
    if (primary) return [];
    const has = new Set(rack.vinylIds);
    return mine.filter((v) => !has.has(v.id));
  }, [primary, rack.vinylIds, mine]);

  // solo los géneros que quedan por añadir, con cuántos: ninguno lleva a cero
  const genres = useMemo(() => {
    const count = new Map<string, number>();
    for (const v of outside) if (v.genre) count.set(v.genre, (count.get(v.genre) ?? 0) + 1);
    return [...count.entries()].sort((a, b) => b[1] - a[1]);
  }, [outside]);

  const q = query.trim();
  const offered = useMemo(
    () => outside.filter((v) => (!genre || v.genre === genre) && (!q || plain(`${v.title} ${v.artist}`).includes(plain(q)))),
    [outside, q, genre],
  );

  return (
    <>
      <div className="shrink-0 border-b border-line px-5 pb-3">
        <div className="flex h-9 items-center gap-2">
          {primary || rack.sharedBy ? (
            <h2 className="min-w-0 flex-1 truncate text-title font-medium text-paper">{rack.name}</h2>
          ) : (
            <input
              // si el nombre no se guarda, el campo vuelve al que sigue teniendo
              key={rack.name}
              defaultValue={rack.name}
              maxLength={RACK_NAME_MAX}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v && v !== rack.name) onRename(v);
                else e.target.value = rack.name;
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  e.currentTarget.value = rack.name;
                }
                if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
              }}
              aria-label="Nombre del rack"
              className="h-9 min-w-0 flex-1 truncate bg-transparent pb-0.5 text-title font-medium text-paper underline decoration-transparent decoration-1 underline-offset-4 outline-none transition-colors hover:decoration-line-strong focus:decoration-line-strong"
            />
          )}
          {menu}
        </div>

        {!preview && !rack.sharedBy && (
          <>
            <Fact label="Quién lo ve">
              <Select
                label="Quién lo ve"
                value={visibility}
                onChange={onSetVisibility}
                options={audiences(visibility, ownLink)}
              />
            </Fact>
            <p aria-live="polite" className="-mt-1 pb-1 text-caption text-content-muted">
              {AUDIENCE_HELP[visibility]}
            </p>
          </>
        )}
        {!preview && !primary && (
          <Fact label="Quién lo edita">
            <button
              type="button"
              onClick={onPeople}
              className="hit flex min-w-0 items-center gap-2 text-caption text-content-secondary transition-colors hover:text-paper"
            >
              {people}
              {people ? (rack.sharedBy ? "Ver" : "Gestionar") : "Invitar"}
            </button>
          </Fact>
        )}
      </div>

      <div data-scrollable className="fade-end min-h-0 flex-1 overflow-y-auto pb-4">
        {inside.length > 0 && (
          <>
            <PanelHead title="Discos" count={inside.length} className="sticky top-0 z-10 bg-surface px-5 pt-2 !h-11">
              {inside.length > 1 && !rack.sharedBy && (
                <Select label="Orden de los discos" value={sortBy} onChange={onSetSort} options={SORT_OPTIONS} />
              )}
            </PanelHead>
            <ul className="px-2.5">
              {inside.map((v) => {
                const at = rack.vinylIds.indexOf(v.id);
                const draggable = sortBy === "custom" && inside.length > 1;
                const over = overIdx === at && dragIdx !== null && dragIdx !== at;
                return (
                  <li
                    key={v.id}
                    draggable={draggable}
                    onDragStart={(e) => {
                      if (!draggable) return;
                      setDragIdx(at);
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
                      if (overIdx !== at) setOverIdx(at);
                    }}
                    onDrop={(e) => {
                      if (!draggable || dragIdx === null) return;
                      e.preventDefault();
                      if (dragIdx !== at) onReorder(dragIdx, at);
                      setDragIdx(null);
                      setOverIdx(null);
                    }}
                    className={`group relative ${SLIM} ${dragIdx === at ? "opacity-30" : over ? "bg-fill" : "hover:bg-fill-subtle"} ${
                      draggable ? "cursor-grab active:cursor-grabbing" : ""
                    }`}
                  >
                    {/* se coge de cualquier sitio; el asa lo dice, en el margen */}
                    {draggable && (
                      <svg
                        aria-hidden
                        width="4"
                        height="10"
                        viewBox="0 0 4 10"
                        fill="currentColor"
                        className="reveal-on-hover absolute left-[3px] text-content-faint"
                      >
                        <path d="M0 0h1.4v1.4H0zM2.6 0H4v1.4H2.6zM0 4.3h1.4v1.4H0zM2.6 4.3H4v1.4H2.6zM0 8.6h1.4V10H0zM2.6 8.6H4V10H2.6z" />
                      </svg>
                    )}
                    <Record vinyl={v} year={sortBy === "year"} />
                    <button
                      type="button"
                      hidden={preview && isLibrary}
                      onClick={() => (isLibrary ? setLeaving(v) : onToggleVinyl(v.id))}
                      aria-label={`${isLibrary ? "Eliminar" : "Quitar"} ${v.title}`}
                      // sin ratón encima no ocupa: el nombre llega hasta el borde
                      className="hit-y shrink-0 text-caption text-content-muted transition-colors hover:text-danger [@media(hover:hover)]:sr-only [@media(hover:hover)]:focus-visible:not-sr-only [@media(hover:hover)]:group-hover:not-sr-only"
                    >
                      {isLibrary ? "Eliminar" : "Quitar"}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {outside.length > 0 && (
          <>
            <PanelHead title="Añadir discos" count={offered.length} className={`px-5 ${inside.length ? "mt-4" : "mt-2"}`} />
            <div className="flex h-9 items-center gap-3 px-5">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoFocus={born}
                onKeyDown={(e) => {
                  if (e.key !== "Escape" || !query) return;
                  e.preventDefault();
                  setQuery("");
                }}
                placeholder="Buscar en tu colección"
                aria-label="Buscar un disco para añadir"
                className="h-9 min-w-0 flex-1 bg-transparent text-sub text-paper outline-none placeholder:text-content-muted"
              />
              {genres.length > 1 && (
                <Select
                  label="Filtrar por género"
                  value={genre}
                  onChange={setGenre}
                  options={[
                    { value: "", label: "Todos los géneros" },
                    ...genres.map(([g, n]) => ({ value: g, label: genreLabel(g) ?? g, hint: String(n) })),
                  ]}
                />
              )}
            </div>
            {offered.length === 0 && (
              <p className="px-5 py-2 text-caption text-content-muted">
                No está en tu colección{genre ? " con ese género" : ""}.
              </p>
            )}
            <ul className="px-2.5">
              {offered.map((v) => (
                <li key={v.id}>
                  <button
                    type="button"
                    onClick={() => onToggleVinyl(v.id)}
                    aria-label={`Añadir ${v.title}, de ${v.artist}`}
                    className={`group/add ${SLIM} hover:bg-fill-subtle focus-visible:bg-fill`}
                  >
                    <Record vinyl={v} />
                    <svg
                      width="11"
                      height="11"
                      viewBox="0 0 14 14"
                      fill="none"
                      aria-hidden
                      className="shrink-0 text-content-muted transition-colors group-hover/add:text-paper"
                    >
                      <path d="M7 2v10M2 7h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        {inside.length === 0 && outside.length === 0 && (
          <p className="px-5 pt-5 text-sub text-content-muted">
            {rack.kind === "wishlist" ? "Todavía no hay ningún deseo." : "Todavía no hay ningún disco."}
          </p>
        )}
      </div>

      <div className="shrink-0 border-t border-line p-2.5">
        <button
          type="button"
          onClick={() => onSearch(q)}
          className={`${SLIM} text-content-secondary hover:bg-fill-subtle hover:text-paper focus-visible:bg-fill`}
        >
          <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm bg-fill">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <circle cx="5" cy="5" r="3.6" stroke="currentColor" />
              <path d="M7.7 7.7 10.6 10.6" stroke="currentColor" strokeLinecap="round" />
            </svg>
          </span>
          <span className="min-w-0 flex-1 truncate">
            {q ? `Buscar «${q}» en el catálogo` : "Buscar un disco que no tienes"}
          </span>
        </button>
      </div>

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

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex h-8 items-center justify-between gap-4">
      <span className="shrink-0 text-sub text-content-muted">{label}</span>
      {children}
    </div>
  );
}

function Record({ vinyl, year = false }: { vinyl: Vinyl; year?: boolean }) {
  return (
    <>
      <RetryImg src={coverFor(vinyl)} alt="" loading="lazy" className="h-7 w-7 shrink-0 rounded-[2px] object-cover" />
      <span className="min-w-0 flex-1 truncate">
        <span className="text-paper">{vinyl.title}</span>
        <span className="ml-2 text-caption text-content-muted">
          {vinyl.artist}
          {year && vinyl.year ? ` · ${vinyl.year}` : ""}
        </span>
      </span>
    </>
  );
}
