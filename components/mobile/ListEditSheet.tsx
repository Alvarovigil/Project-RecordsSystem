"use client";

import { useEffect, useMemo, useState } from "react";
import Button from "@/components/ui/Button";
import Sheet, { SheetRow } from "@/components/ui/Sheet";
import Confirm from "@/components/ui/Confirm";
import { useToast, ToastIcon } from "@/components/ui/Toast";
import CollaboratorsSheet, { LeaveRack } from "@/components/community/CollaboratorsSheet";
import { SORT_LABELS, type SortMode, type Collection, RACK_NAME_MAX } from "@/lib/collections";
import { VISIBILITY } from "@/lib/visibility";
import { coverFor } from "@/lib/cover";
import type { Vinyl } from "@/lib/types";
import type { ListVisibility } from "@/lib/data/types";

import RetryImg from "@/components/ui/RetryImg";
/**
 * Everything you can do TO a list, as opposed to inside it.
 *
 * On a desktop this lives in a 750-line panel with hover-revealed pencils and
 * a right-click menu. None of those exist on a phone, and the result was that
 * renaming, sorting, publishing and deleting a list were simply unavailable
 * there — the feature wasn't small on mobile, it was missing.
 *
 * The shape is the iOS convention because it is the one people already know:
 * a sheet of rows, grouped by consequence, with the destructive row last and
 * visually apart. Renaming happens in place rather than in a second dialogue —
 * a sheet that opens a sheet to change one word is a flow nobody finishes.
 *
 * `window.prompt` used to do this job. It works, and it also announces that
 * nobody looked at this screen.
 */
export default function ListEditSheet({
  open,
  onClose,
  list,
  visibility,
  isPrimary,
  myId,
  onRename,
  onDelete,
  onSetSort,
  onSetVisibility,
  records,
  onRemoveRecord,
  onDeleteRecord,
  mine,
  onAddRecord,
}: {
  open: boolean;
  onClose: () => void;
  list: Collection | null;
  visibility: ListVisibility;
  /** the collection and the wishlist: neither renamed nor deleted */
  isPrimary: boolean;
  myId: string;
  /** devuelven si se ha guardado; si no, quien guarda ya lo ha dicho */
  onRename: (id: string, name: string) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
  onSetSort: (id: string, sortBy: SortMode) => void;
  onSetVisibility: (id: string, v: ListVisibility) => Promise<boolean>;
  /** what is inside the list, in its own order */
  records: Vinyl[];
  onRemoveRecord: (listId: string, vinylId: string) => void;
  /** en Mi Colección, quitar es dejar de tenerlo */
  onDeleteRecord: (vinylId: string) => void;
  /** tus discos: de donde se llena el rack */
  mine: Vinyl[];
  onAddRecord: (listId: string, v: Vinyl) => void;
}) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [pane, setPane] = useState<"root" | "sort" | "visibility" | "records" | "add">("root");
  const [deleting, setDeleting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [leaving, setLeaving] = useState(false);

  /** el disco que se va a quitar de Mi Colección, a la espera del sí */
  const [dropping, setDropping] = useState<Vinyl | null>(null);
  const [query, setQuery] = useState("");

  const listId = list?.id;
  const listName = list?.name;
  useEffect(() => {
    if (!open || !listId) return;
    setPane("root");
    setQuery("");
  }, [open, listId]);
  useEffect(() => {
    if (open && listName) setName(listName);
  }, [open, listName]);

  const outside = useMemo(() => {
    const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const q = norm(query.trim());
    return mine.filter(
      (v) => !list?.vinylIds.includes(v.id) && (!q || norm(`${v.title} ${v.artist}`).includes(q)),
    );
  }, [mine, list, query]);

  if (!list) return null;
  const isCollection = list.kind === "collection";
  /** el rack es de otra persona y colaboras: los discos sí, lo demás es suyo */
  const theirs = list.sharedBy;

  /** «hecho» se dice cuando está hecho, no cuando se ha pedido */
  const confirmed = async (write: Promise<boolean>, message: string, icon = ToastIcon.list) => {
    if (await write) toast.show(message, { media: { icon } });
  };

  const commitName = () => {
    const clean = name.trim();
    if (theirs || isPrimary || !clean || clean === list.name) return;
    void confirmed(onRename(list.id, clean), "Rack renombrado");
  };

  return (
    <>
      <Sheet
        open={open}
        onClose={() => {
          commitName();
          onClose();
        }}
        title={
          pane === "root"
            ? isPrimary
              ? list.name
              : "Editar el rack"
            : pane === "sort"
              ? "Ordenar por"
              : pane === "records"
                ? "Discos"
                : pane === "add"
                  ? "Añadir discos"
                : "Quién puede verlo"
        }
        subtitle={pane === "root" ? `${list.vinylIds.length} ${list.vinylIds.length === 1 ? "disco" : "discos"}` : list.name}
        size={pane === "records" || pane === "add" ? "tall" : "auto"}
        width={400}
        action={
          pane !== "root" ? (
            <Button size="sm" variant="ghost" onClick={() => setPane("root")}>
              Atrás
            </Button>
          ) : undefined
        }
      >
        {pane === "root" && (
          <>
            {theirs ? (
              <p className="px-5 pt-4 text-sub text-content-muted">
                {list.name}, de {theirs.displayName}. Puedes añadir discos y quitar los que hayas puesto.
              </p>
            ) : isPrimary ? null : (
            <div className="px-5 pb-1 pt-4">
              <label className="label text-content-muted" htmlFor="list-name">
                Nombre
              </label>
              <input
                id="list-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={RACK_NAME_MAX}
                onBlur={commitName}
                // «Hecho» en el teclado es guardar: al soltar el campo se guarda
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                enterKeyHint="done"
                className="mt-2 h-11 w-full rounded-control border border-line-strong bg-transparent px-3 text-body text-paper outline-none transition-colors focus:border-line-focus"
              />
            </div>
            )}

            <div className={isPrimary ? "py-1" : "mt-3 border-t border-line py-1"}>
              {/* The desktop panel edits a list's contents behind a pencil that
                  appears on hover. There is no hover here, and without a door
                  of its own the only way to take a record out on a phone was to
                  open the record itself and go looking — so the list you are
                  already editing gets its own row. */}
              <SheetRow
                label="Discos"
                detail={`${list.vinylIds.length}`}
                onClick={() => setPane("records")}
              />
              {!isPrimary && <SheetRow label="Añadir discos" onClick={() => setPane("add")} />}
              {!theirs && (
              <>
              <SheetRow
                label="Ordenar por"
                detail={SORT_LABELS[(list.sortBy ?? "custom") as SortMode]}
                onClick={() => setPane("sort")}
              />
              <SheetRow
                label="Quién puede verlo"
                detail={VISIBILITY[visibility].short}
                onClick={() => setPane("visibility")}
              />
              </>
              )}
              {!isPrimary && (
                <SheetRow label={theirs ? "Quién lo edita" : "Invitar a editar"} onClick={() => setSharing(true)} />
              )}
            </div>

            {!isPrimary && (
              <div className="border-t border-line py-1">
                {theirs ? (
                  <SheetRow label="Salir del rack" danger onClick={() => setLeaving(true)} />
                ) : (
                  <SheetRow label="Borrar el rack" danger onClick={() => setDeleting(true)} />
                )}
              </div>
            )}
            {isPrimary && (
              // Saying why the option is missing beats a greyed-out row that
              // makes people tap it repeatedly to find out.
              <p className="mx-2 mt-1 border-t border-line px-3 pb-3.5 pt-3 text-caption leading-relaxed text-content-muted">
                Tu colección y tu lista de deseos son fijas: no se renombran ni se borran.
              </p>
            )}
          </>
        )}

        {pane === "records" && (
          <div className="pb-2">
            {records.length === 0 ? (
              <p className="px-5 py-6 text-sub leading-relaxed text-content-muted">
                {isPrimary ? "Aquí no hay discos todavía." : "Este rack está vacío. Vuelve atrás y toca «Añadir discos»."}
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {records.map((v) => (
                  <li key={v.id} className="flex items-center gap-3 px-5 py-2.5">
                    <RetryImg
                      src={coverFor(v)}
                      alt=""
                      loading="lazy"
                      className="h-10 w-10 shrink-0 rounded-sm object-cover"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sub text-paper">{v.title}</span>
                      <span className="block truncate text-caption text-content-muted">
                        {v.artist}
                      </span>
                    </span>
                    {/* One press, and the undo lives in the toast. A confirm
                        dialogue per record turns tidying a list into forty
                        dialogues. */}
                    <button
                      onClick={() => (isCollection ? setDropping(v) : onRemoveRecord(list.id, v.id))}
                      aria-label={`Quitar ${v.title} de ${list.name}`}
                      className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line text-content-muted transition-colors hover:border-danger hover:text-danger"
                    >
                      <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden>
                        <path d="M2 6h8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                      </svg>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mx-2 mt-1 border-t border-line px-3 pb-3.5 pt-3 text-caption leading-relaxed text-content-muted">
              {isCollection
                ? "Quitar un disco de aquí lo saca también de todos tus racks."
                : theirs
                  ? "Solo puedes quitar los discos que hayas puesto tú."
                  : isPrimary
                    ? "Quitar un disco de aquí lo saca de tus deseos."
                    : "Quitarlos de aquí no los borra de tu colección."}
            </p>
          </div>
        )}

        {pane === "add" && (
          <div className="pb-4">
            <div className="px-5 pb-2 pt-4">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar en tu colección"
                aria-label="Buscar un disco para añadir"
                autoComplete="off"
                enterKeyHint="search"
                className="h-11 w-full rounded-control border border-line-strong bg-transparent px-3 text-body text-paper outline-none placeholder:text-content-faint focus:border-line-focus"
              />
            </div>
            {outside.length === 0 ? (
              <p className="px-5 py-4 text-sub leading-relaxed text-content-muted">
                {query.trim()
                  ? `Nada en tu colección con «${query.trim()}».`
                  : "Todos tus discos están ya en este rack."}
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {outside.map((v) => (
                  <li key={v.id}>
                    <button
                      onClick={() => onAddRecord(list.id, v)}
                      aria-label={`Añadir ${v.title} a ${list.name}`}
                      className="pressable flex w-full items-center gap-3 px-5 py-2.5 text-left"
                    >
                      <RetryImg
                        src={coverFor(v)}
                        alt=""
                        loading="lazy"
                        className="h-10 w-10 shrink-0 rounded-sm object-cover"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sub text-paper">{v.title}</span>
                        <span className="block truncate text-caption text-content-muted">{v.artist}</span>
                      </span>
                      <span
                        aria-hidden
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line text-content-muted"
                      >
                        <svg width="11" height="11" viewBox="0 0 12 12">
                          <path d="M2 6h8M6 2v8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                        </svg>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {pane === "sort" && (
          <div className="py-1">
            {(Object.keys(SORT_LABELS) as SortMode[]).map((mode) => (
              <SheetRow
                key={mode}
                label={SORT_LABELS[mode]}
                detail={(list.sortBy ?? "custom") === mode ? "✓" : undefined}
                onClick={() => {
                  onSetSort(list.id, mode);
                  setPane("root");
                }}
              />
            ))}
          </div>
        )}

        {pane === "visibility" && (
          <div className="py-1">
            {(Object.keys(VISIBILITY) as ListVisibility[]).map((v) => (
              <SheetRow
                key={v}
                label={VISIBILITY[v].label}
                detail={visibility === v ? "✓" : undefined}
                onClick={() => {
                  void confirmed(onSetVisibility(list.id, v), VISIBILITY[v].confirm);
                  setPane("root");
                }}
              />
            ))}
            <p className="mx-2 mt-1 border-t border-line px-3 pb-3.5 pt-3 text-caption leading-relaxed text-content-muted">
              {VISIBILITY[visibility].help}
            </p>
          </div>
        )}
      </Sheet>

      <CollaboratorsSheet
        open={sharing}
        onClose={() => setSharing(false)}
        listId={list.id}
        listTitle={list.name}
        isOwner={!theirs}
        myId={myId}
      />

      <LeaveRack
        open={leaving}
        onClose={() => setLeaving(false)}
        onLeft={onClose}
        listId={list.id}
        listTitle={list.name}
      />

      <Confirm
        open={Boolean(dropping)}
        onClose={() => setDropping(null)}
        title="Saldrá de tu colección"
        body={`${dropping?.title ?? ""} saldrá también de todos tus racks.`}
        confirmLabel="Eliminar"
        onConfirm={() => {
          if (dropping) onDeleteRecord(dropping.id);
          setDropping(null);
        }}
      />

      <Confirm
        open={deleting}
        onClose={() => setDeleting(false)}
        title={`Se borrará «${list.name}»`}
        body={
          list.vinylIds.length === 0
            ? "El rack desaparece. No tiene discos dentro."
            : list.vinylIds.length === 1
              ? "El rack desaparece. Su disco sigue en tu colección."
              : `El rack desaparece. Los ${list.vinylIds.length} discos siguen en tu colección.`
        }
        confirmLabel="Borrar el rack"
        onConfirm={() => {
          void onDelete(list.id);
          onClose();
        }}
      />
    </>
  );
}
