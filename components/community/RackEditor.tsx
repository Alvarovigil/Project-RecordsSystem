"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { audiences } from "@/components/community/RackAudience";
import { SLIM } from "@/components/community/RackRow";
import Confirm from "@/components/ui/Confirm";
import PanelHead, { PANEL_END, PANEL_PILL, PanelFact } from "@/components/ui/PanelHead";
import RetryImg from "@/components/ui/RetryImg";
import Select from "@/components/ui/Select";
import { RACK_NAME_MAX, SORT_OPTIONS, sortedVinylIds, type Collection, type SortMode } from "@/lib/collections";
import { coverFor } from "@/lib/cover";
import type { ListVisibility } from "@/lib/data/types";
import { genreLabel } from "@/lib/doors";
import { alsoGoneFor } from "@/lib/shared-collection";
import type { Vinyl } from "@/lib/types";

const plain = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/**
 * Editar un rack, en la columna.
 *
 * Tres bloques, con el corte de PanelHead entre ellos: los ajustes, los discos
 * que tiene y los que se le pueden añadir. Los de dentro van numerados y a todo
 * color; los de fuera, apagados y con su «+», para saber cuál es cuál sin leer.
 * El título de «Añadir discos» no se va nunca: mientras su sección queda más
 * abajo espera al pie, y pulsarlo lleva a ella. Buscar uno que no tienes, debajo.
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

  /** la sección de añadir queda más abajo de lo que se ve */
  const [below, setBelow] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const start = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const canAdd = !primary && mine.length > 0;
  useEffect(() => {
    const root = scroller.current;
    const mark = start.current;
    if (!root || !mark) return setBelow(false);
    // la marca está justo encima del título, que mide 52 y se queda pegado al pie
    const seen = new IntersectionObserver(
      ([e]) => setBelow(!e.isIntersecting && e.boundingClientRect.top > (e.rootBounds?.top ?? 0)),
      { root, rootMargin: "0px 0px -52px 0px" },
    );
    seen.observe(mark);
    return () => seen.disconnect();
  }, [canAdd]);
  const goAdd = () => {
    const root = scroller.current;
    const mark = start.current;
    if (!root || !mark) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    root.scrollTo({
      top: root.scrollTop + mark.getBoundingClientRect().top - root.getBoundingClientRect().top,
      behavior: calm ? "auto" : "smooth",
    });
    field.current?.focus({ preventScroll: true });
  };

  const q = query.trim();
  const offered = useMemo(
    () => outside.filter((v) => (!genre || v.genre === genre) && (!q || plain(`${v.title} ${v.artist}`).includes(plain(q)))),
    [outside, q, genre],
  );

  return (
    <>
      <div className={`shrink-0 border-b border-line px-5 ${PANEL_END}`}>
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

        {!preview && (!primary || !rack.sharedBy) && (
          <dl className="mt-2">
            {!rack.sharedBy && (
              <PanelFact label="Quién lo ve" tall>
                <Select
                  look="pill"
                  label="Quién lo ve"
                  value={visibility}
                  onChange={onSetVisibility}
                  options={audiences(visibility, ownLink)}
                />
              </PanelFact>
            )}
            {isLibrary && (
              <PanelFact label="Con quién la compartes" tall>
                <button type="button" onClick={onPeople} aria-haspopup="dialog" className={PANEL_PILL}>
                  {people || "Con nadie"}
                </button>
              </PanelFact>
            )}
            {/* de cuando se invitaba a un rack: se ve quién quedó dentro */}
            {!primary && people && (
              <PanelFact label="Quién lo edita" tall>
                <button type="button" onClick={onPeople} aria-haspopup="dialog" className={PANEL_PILL}>
                  {people}
                  {rack.sharedBy ? "Ver" : "Gestionar"}
                </button>
              </PanelFact>
            )}
          </dl>
        )}
      </div>

      <div ref={scroller} data-scrollable className={`min-h-0 flex-1 overflow-y-auto ${canAdd ? "" : "fade-end"}`}>
        {inside.length > 0 && (
          <>
            <PanelHead title="Discos" count={inside.length} className="sticky top-0 z-10 bg-surface px-5">
              {inside.length > 1 && !rack.sharedBy && (
                <Select label="Orden de los discos" value={sortBy} onChange={onSetSort} options={SORT_OPTIONS} />
              )}
            </PanelHead>
            <ul className={`px-2.5 ${PANEL_END}`}>
              {inside.map((v, i) => {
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
                    {/* su puesto en el rack; con el ratón encima, el asa: se
                        coge de cualquier sitio y se cambia de puesto */}
                    <span
                      aria-hidden
                      className={`relative shrink-0 text-caption tabular-nums text-content-faint ${inside.length > 99 ? "w-6" : "w-4"}`}
                    >
                      <span className={draggable ? "transition-opacity duration-fast group-hover:opacity-0" : ""}>{i + 1}</span>
                      {draggable && (
                        <svg
                          width="6"
                          height="10"
                          viewBox="0 0 6 10"
                          fill="currentColor"
                          className="absolute left-0 top-1/2 -translate-y-1/2 text-content-muted opacity-0 transition-opacity duration-fast group-hover:opacity-100"
                        >
                          <path d="M0 0h1.6v1.6H0zM3.4 0H5v1.6H3.4zM0 4.2h1.6v1.6H0zM3.4 4.2H5v1.6H3.4zM0 8.4h1.6V10H0zM3.4 8.4H5V10H3.4z" />
                        </svg>
                      )}
                    </span>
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

        {canAdd && (
          <>
            <div ref={start} aria-hidden />
            <PanelHead
              title="Añadir discos"
              count={outside.length || undefined}
              // pegado arriba al llegar y al pie mientras no se llega
              className={`bg-surface px-5 ${outside.length ? "sticky -top-px bottom-0 z-20" : ""} ${inside.length ? "" : "border-t-0"}`}
            >
              {below && outside.length > 0 && (
                <button
                  type="button"
                  onClick={goAdd}
                  aria-label="Ir a añadir discos"
                  className="absolute inset-0 flex items-center justify-end px-5 text-content-secondary transition-colors hover:text-paper"
                >
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
                    <path d="M6 1.8v8.2M2.6 6.8 6 10.2l3.4-3.4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              )}
            </PanelHead>
            {outside.length === 0 && (
              <p className="px-5 pb-5 text-sub text-content-muted">Ya están todos los de tu colección.</p>
            )}
          </>
        )}
        {outside.length > 0 && (
          <div className={PANEL_END}>
            {/* un campo de los del buscador: la raya, y dentro de ella el género */}
            <div className="mx-5 mb-2 flex h-10 items-center gap-2.5 border-b border-line-strong transition-colors focus-within:border-line-focus">
              <svg width="13" height="13" viewBox="0 0 12 12" fill="none" aria-hidden className="shrink-0 text-content-muted">
                <circle cx="5" cy="5" r="3.6" stroke="currentColor" />
                <path d="M7.7 7.7 10.6 10.6" stroke="currentColor" strokeLinecap="round" />
              </svg>
              <input
                ref={field}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoFocus={born}
                onKeyDown={(e) => {
                  if (e.key !== "Escape" || !query) return;
                  e.preventDefault();
                  setQuery("");
                }}
                placeholder="Buscar en lo tuyo"
                aria-label="Buscar un disco para añadir"
                className="h-9 min-w-0 flex-1 bg-transparent text-sub text-paper outline-none placeholder:text-content-muted"
              />
              {genres.length > 1 && (
                <Select
                  label="Filtrar por género"
                  value={genre}
                  onChange={setGenre}
                  options={[
                    { value: "", label: "Género" },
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
                    <Record vinyl={v} out />
                    <span
                      aria-hidden
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line-strong text-content-secondary transition-colors group-hover/add:border-paper group-hover/add:bg-paper group-hover/add:text-ink"
                    >
                      <svg width="9" height="9" viewBox="0 0 14 14" fill="none">
                        <path d="M7 2v10M2 7h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                      </svg>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {inside.length === 0 && outside.length === 0 && !canAdd && (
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
          <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center border border-line">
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
        body={`${leaving?.title ?? ""} saldrá también de todos tus racks.${alsoGoneFor(rack.sharedWith)}`}
        confirmLabel="Eliminar"
        onConfirm={() => {
          if (leaving) onDeleteVinyl(leaving.id);
          setLeaving(null);
        }}
      />
    </>
  );
}

function Record({
  vinyl,
  year = false,
  out = false,
}: {
  vinyl: Vinyl;
  year?: boolean;
  /** todavía no está en el rack: apagado hasta que se le pasa el ratón */
  out?: boolean;
}) {
  return (
    <>
      <RetryImg src={coverFor(vinyl)} alt="" loading="lazy" className={`h-7 w-7 shrink-0 rounded-[2px] object-cover ${out ? "opacity-45 transition-opacity duration-fast group-hover/add:opacity-100 group-focus-visible/add:opacity-100" : ""}`}
      />
      <span className="min-w-0 flex-1 truncate">
        <span className={out ? "text-content-secondary transition-colors group-hover/add:text-paper" : "text-paper"}>{vinyl.title}</span>
        <span className="ml-2 text-caption text-content-muted">
          {vinyl.artist}
          {year && vinyl.year ? ` · ${vinyl.year}` : ""}
        </span>
      </span>
    </>
  );
}
