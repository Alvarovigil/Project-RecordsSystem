"use client";

import type { ListVisibility } from "@/lib/data/types";
import { RackAudienceLine } from "@/components/community/RackAudience";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import RackMark from "@/components/ui/RackMark";
import SplitButton, { SPLIT_TAIL_SM } from "@/components/ui/SplitButton";
import { type Collection, RACK_NAME_MAX } from "@/lib/collections";
import { rackOfCollection } from "@/lib/rack";
import Tooltip from "@/components/ui/Tooltip";

type CoverOf = (vinylId: string) => string | null;

const isPrimary = (c: Collection) => (c.kind ?? "custom") !== "custom";

type PickerProps = {
  collections: Collection[];
  targetId: string;
  anchor: HTMLElement | null;
  /** por qué lado se alinea con lo que lo abre */
  align?: "start" | "end";
  disabledIds?: string[];
  onPick: (listId: string) => void;
  coverOf?: CoverOf;
  onCreate: (name: string, visibility?: ListVisibility) => Promise<string>;
  onClose: () => void;
};

/**
 * Floating list picker. Lives in fixed coordinates because the results list
 * scrolls and would clip it.
 */
export function ListPicker({
  collections,
  targetId,
  anchor,
  align = "end",
  disabledIds = [],
  onPick,
  coverOf,
  onCreate,
  onClose,
}: PickerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [visibility, setVisibility] = useState<ListVisibility>("public");
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number } | null>(null);

  useLayoutEffect(() => {
    const r = anchor?.getBoundingClientRect();
    if (!r) return;
    const W = 272;
    const x = align === "end" ? r.right - W : r.left;
    const left = Math.max(12, Math.min(x, window.innerWidth - W - 12));
    // sin sitio debajo, hacia arriba: nunca encima del botón que lo abre. Con
    // hueco de más para cuando se está poniendo nombre a uno nuevo
    const need = (panelRef.current?.offsetHeight ?? 320) + 56;
    const below = window.innerHeight - r.bottom - 6;
    if (below >= need) setPos({ top: r.bottom + 6, left });
    else if (r.top - 6 >= need) setPos({ bottom: window.innerHeight - r.top + 6, left });
    else setPos({ top: Math.max(12, window.innerHeight - need), left });
  }, [anchor, align]);

  // con autoFocus no entraba: hasta tener sitio el panel está oculto, y lo
  // escrito caía en el buscador de detrás
  const placed = pos !== null;
  useEffect(() => {
    if (placed) searchRef.current?.focus({ preventScroll: true });
  }, [placed]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (panelRef.current?.contains(t) || anchor?.contains(t)) return;
      onClose();
    };
    // Esc closes the picker only — the search behind it must stay open
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        // el teclado vuelve a donde estaba
        const back = anchor?.matches("button") ? anchor : anchor?.querySelector<HTMLElement>("[aria-expanded]");
        back?.focus({ preventScroll: true });
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const stops = [...(panelRef.current?.querySelectorAll<HTMLElement>("[data-stop]:not(:disabled)") ?? [])];
        const at = stops.indexOf(document.activeElement as HTMLElement);
        // escribiendo el nombre, las flechas son del texto
        if (at < 0) return;
        e.preventDefault();
        e.stopPropagation();
        stops[Math.max(0, Math.min(stops.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)))].focus();
      }
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [anchor, onClose]);

  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const listed = collections.filter((c) => !q.trim() || norm(c.name).includes(norm(q.trim())));
  const primaries = listed.filter(isPrimary);
  const customs = listed.filter((c) => !isPrimary(c));

  const Row = ({ c }: { c: Collection }) => {
    const off = disabledIds.includes(c.id);
    const { cover, count } = rackOfCollection(c, coverOf);
    return (
      <button
        onClick={() => !off && onPick(c.id)}
        disabled={off}
        data-stop
        aria-current={c.id === targetId || undefined}
        className={`${ROW} ${off ? "cursor-default text-content-faint" : "text-paper hover:bg-fill focus-visible:bg-fill"}`}
      >
        <span className={off ? "opacity-40" : ""}>
          <RackMark cover={cover} count={count} size={28} />
        </span>
        <span className="min-w-0 flex-1 truncate">{c.name}</span>
        {/* el punto, antes del número: así los números caen en columna */}
        {c.id === targetId && !off && <span className="h-1 w-1 shrink-0 rounded-full bg-paper" />}
        {off ? (
          <Check />
        ) : (
          <span className="shrink-0 text-caption tabular-nums text-content-muted">{c.vinylIds.length}</span>
        )}
      </button>
    );
  };

  return (
    <div
      ref={panelRef}
      data-picker
      style={pos ?? { visibility: "hidden" }}
      className="fixed z-[60] w-[272px] overflow-hidden nest-lg bg-surface-overlay shadow-popover ring-1 ring-inset ring-paper/[0.08]"
    >
      <div className="border-b border-line px-3 py-2.5">
        <input
          data-stop
          aria-label="Buscar rack"
          ref={searchRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || !q.trim()) return;
            e.preventDefault();
            // uno solo: es ese. Ninguno: se crea con ese nombre
            if (listed.length === 1 && !disabledIds.includes(listed[0].id)) onPick(listed[0].id);
            else if (listed.length === 0) formRef.current?.requestSubmit();
          }}
          placeholder="Buscar rack…"
          className="block w-full bg-transparent text-sub text-paper outline-none placeholder:text-content-muted"
        />
      </div>
      {/* corta por media fila: se ve que hay más debajo */}
      <div data-scrollable className="max-h-[212px] overflow-y-auto nest-p-1">
        {primaries.map((c) => (
          <Row key={c.id} c={c} />
        ))}
        {primaries.length > 0 && customs.length > 0 && <div className="mx-2 my-1 h-px bg-line" />}
        {customs.map((c) => (
          <Row key={c.id} c={c} />
        ))}
        {listed.length === 0 && (
          <div className="px-2 py-2 text-caption text-content-muted">Ningún rack con ese nombre</div>
        )}
      </div>
      <div className="border-t border-line nest-p-1">
        {creating || (q.trim() && listed.length === 0) ? (
          <form
            ref={formRef}
            onSubmit={async (e) => {
              e.preventDefault();
              const name = String(new FormData(e.currentTarget).get("name") ?? "").trim();
              if (!name || busy) return;
              setBusy(true);
              try {
                onPick(await onCreate(name, visibility));
              } catch {
                // useLibrary ya ha dicho por qué; lo escrito sigue aquí
              } finally {
                setBusy(false);
              }
            }}
          >
          <div className="flex items-center gap-2.5 px-2 py-1">
          <RackMark fresh size={28} />
          <input
            autoFocus={creating}
            key={creating ? "nuevo" : q}
            name="name"
            defaultValue={q.trim()}
            aria-label="Nombre del rack nuevo"
            placeholder="Nombre del rack"
            maxLength={RACK_NAME_MAX}
            className="min-w-0 flex-1 bg-transparent text-sub text-paper outline-none placeholder:text-content-muted"
          />
          <button
            type="submit"
            disabled={busy}
            className="pressable hit-y h-7 shrink-0 rounded-full bg-paper px-3 text-caption font-medium text-ink disabled:opacity-40"
          >
            Crear
          </button>
          </div>
          <div className="px-2 pb-2 pt-1.5">
            <RackAudienceLine value={visibility} onChange={setVisibility} />
          </div>
          </form>
        ) : (
          <button
            onClick={() => setCreating(true)}
            data-stop
            className={`${ROW} text-content-secondary hover:bg-fill hover:text-paper focus-visible:bg-fill`}
          >
            <RackMark fresh size={28} />
            Rack nuevo
          </button>
        )}
      </div>
    </div>
  );
}

/** una fila del desplegable; el foco del teclado se ve como el del ratón */
const ROW =
  "flex w-full items-center gap-2.5 rounded-in-md px-2 py-1 text-left text-sub transition-colors duration-fast focus-visible:outline-none";

/**
 * The destination, stated ONCE above the results instead of repeated on every
 * row. Everything you save goes here until you change it.
 */
export function DestinationBar({
  collections,
  targetId,
  onTargetChange,
  onCreateList,
  coverOf,
}: {
  collections: Collection[];
  targetId: string;
  coverOf?: CoverOf;
  onTargetChange: (id: string) => void;
  onCreateList: (name: string, visibility?: ListVisibility) => Promise<string>;
}) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const target = collections.find((c) => c.id === targetId) ?? collections[0];

  return (
    <div className="flex items-center gap-2">
      <span className="label text-content-muted">Guardar en</span>
      <button
        ref={btnRef}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`pressable hit-y flex h-7 items-center gap-1.5 rounded-full pl-3 pr-2.5 text-caption font-medium text-paper transition-colors duration-fast hover:bg-fill-strong ${open ? "bg-fill-strong" : "bg-fill"}`}
      >
        <span className="max-w-[200px] truncate">{target?.name ?? "Rack"}</span>
        <Down />
      </button>
      {open && (
        <ListPicker
          collections={collections}
          targetId={targetId}
          anchor={btnRef.current}
          align="start"
          coverOf={coverOf}
          onCreate={onCreateList}
          onPick={(id) => {
            onTargetChange(id);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

function Down() {
  return (
    <svg width="9" height="9" viewBox="0 0 8 8" fill="none" aria-hidden className="shrink-0">
      <path d="M1.2 2.7 4 5.4l2.8-2.7" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** ya está guardado ahí; el verde es suyo aunque la fila vaya apagada */
function Check() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" className="shrink-0 text-success" aria-hidden>
      <path d="M2 6.4 L4.6 9 L10 3.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Lo que se hace con una fila: guardarla donde dice arriba o, con la flecha,
 * en otro sitio. Una sola pastilla de contorno, que no compite con el disco.
 */
export function RowSave({
  collections,
  targetId,
  containedIn = [],
  savedIn = null,
  busy = false,
  onSave,
  onUndo,
  onCreateList,
  onTargetChange,
  coverOf,
}: {
  collections: Collection[];
  targetId: string;
  coverOf?: CoverOf;
  containedIn?: string[];
  savedIn?: string | null;
  busy?: boolean;
  onSave: (listId: string) => void;
  onUndo?: (listId: string) => void;
  onCreateList: (name: string, visibility?: ListVisibility) => Promise<string>;
  onTargetChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const justSaved = savedIn ? collections.find((c) => c.id === savedIn) : null;
  const already = containedIn.includes(targetId);

  if (justSaved) {
    return (
      <div className="flex shrink-0 items-center gap-3 pr-1 text-caption">
        <span className="flex items-center gap-1.5 text-content-secondary">
          <Check />
          <span className="max-w-[120px] truncate">{justSaved.name}</span>
        </span>
        {onUndo && (
          <button
            onClick={() => onUndo(justSaved.id)}
            className="hit-y text-content-muted transition-colors hover:text-paper"
          >
            Deshacer
          </button>
        )}
      </div>
    );
  }

  if (already) {
    return (
      <span className="flex shrink-0 items-center gap-1.5 pr-1 text-caption text-content-muted">
        <Check />
        Guardado
      </span>
    );
  }

  return (
    <div ref={wrapRef} className="shrink-0">
      <SplitButton
        variant="secondary"
        size="sm"
        onClick={() => onSave(targetId)}
        disabled={busy}
        tail={
          <Tooltip label="Guardar en otro rack">
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              disabled={busy}
              aria-expanded={open}
              aria-label="Guardar en otro rack"
              className={SPLIT_TAIL_SM}
            >
              <Down />
            </button>
          </Tooltip>
        }
      >
        {busy ? "Guardando…" : "Guardar"}
      </SplitButton>
      {open && (
        <ListPicker
          collections={collections}
          targetId={targetId}
          anchor={wrapRef.current}
          coverOf={coverOf}
          disabledIds={containedIn}
          onCreate={onCreateList}
          onPick={(id) => {
            onTargetChange(id);
            setOpen(false);
            onSave(id);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
