"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import PickSlots from "@/components/record/PickSlots";
import PickTile from "@/components/record/PickTile";
import Button from "@/components/ui/Button";
import Confirm from "@/components/ui/Confirm";
import EmptyState from "@/components/ui/EmptyState";
import Sheet from "@/components/ui/Sheet";
import { cleanArtist } from "@/lib/artist";
import { coverFor } from "@/lib/cover";
import { haptic } from "@/lib/platform";
import { openSearch } from "@/lib/search-door";
import type { Vinyl } from "@/lib/types";

const PAGE = 48;
const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/**
 * Elegir con qué te presentas: hasta tres discos, en orden.
 *
 * Arriba la colección, abajo y siempre a la vista los tres sitios tal como
 * saldrán en el perfil. Con los tres puestos, tocar otro no se queda muerto ni
 * decide por ti: pregunta por cuál se cambia. Con uno o dos también se guarda,
 * y cerrar con cambios sin guardar pregunta antes.
 */
export default function PickThreeSheet({
  open,
  onClose,
  records,
  current,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  /** tu colección */
  records: Vinyl[];
  /** ids, en orden */
  current: string[];
  /** si se ha guardado; si no, la hoja se queda abierta con lo elegido */
  onSave: (ids: string[]) => Promise<boolean>;
}) {
  const byId = useMemo(() => new Map(records.map((v) => [v.id, v])), [records]);
  // uno que ya no está en la colección no ocupa sitio
  const start = useMemo(() => current.filter((id) => byId.has(id)).slice(0, 3), [current, byId]);
  const [chosen, setChosen] = useState<string[]>(start);
  const [waiting, setWaiting] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [count, setCount] = useState(PAGE);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const from = useRef(new Map<string, DOMRect>());

  // al abrir, desde lo guardado; con ella abierta, lo elegido no se pisa
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setChosen(start);
      setWaiting(null);
      setQuery("");
      setCount(PAGE);
    }
  }

  const q = norm(useDeferredValue(query).trim());
  const shown = useMemo(
    () => (q ? records.filter((v) => norm(`${v.title} ${cleanArtist(v.artist)}`).includes(q)) : records),
    [q, records],
  );

  const changed = chosen.join() !== start.join();
  const seats = Math.min(3, records.length);
  const left = seats - chosen.length;

  const swap = (out: string, into: string) => {
    haptic("tick");
    setChosen((prev) => prev.map((x) => (x === out ? into : x)));
    setWaiting(null);
  };
  const toggle = (id: string, rect: DOMRect) => {
    const on = chosen.includes(id);
    if (waiting) {
      if (id === waiting) return setWaiting(null);
      if (on) return swap(id, waiting);
    }
    if (!on) from.current.set(id, rect);
    if (!on && chosen.length >= 3) {
      if (waiting) from.current.delete(waiting);
      haptic("tick");
      return setWaiting(id);
    }
    haptic("tick");
    setChosen(on ? chosen.filter((x) => x !== id) : [...chosen, id]);
  };

  const close = () => {
    if (busy) return;
    if (changed) setLeaving(true);
    else onClose();
  };
  const save = async () => {
    setBusy(true);
    try {
      if (await onSave(chosen)) onClose();
    } finally {
      setBusy(false);
    }
  };

  const hint = waiting
    ? "¿Por cuál lo cambias?"
    : left > 0
      ? chosen.length === 0
        ? `Elige ${seats === 3 ? "tres" : seats === 2 ? "dos" : "uno"}`
        : `Elige ${left === 1 ? "uno" : "dos"} más`
      : chosen.length > 1
        ? "Arrastra para ordenar"
        : "";

  return (
    <>
      <Sheet
        open={open}
        onClose={close}
        title="Tus tres discos favoritos"
        subtitle="Lo primero que se ve en tu perfil"
        size="full"
        width={560}
      >
        {records.length === 0 ? (
          <EmptyState
            art="records"
            title="Aún no tienes discos"
            body="Guarda alguno en tu colección y elígelo aquí."
            action={{
              label: "Buscar un disco",
              onClick: () => {
                onClose();
                openSearch();
              },
            }}
          />
        ) : (
          <div
            className={`flex flex-1 flex-col ${records.length > 8 ? "md:min-h-[min(calc(78vh-4.25rem),40.75rem)]" : ""}`}
            onKeyDownCapture={(e) => {
              if (e.key !== "Escape" || !waiting) return;
              // deja de preguntar; la hoja sigue
              e.stopPropagation();
              setWaiting(null);
            }}
          >
            {records.length > 8 && (
              <div className="z-10 px-5 pb-4 pt-4 md:sticky md:top-0 md:bg-ink">
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setCount(PAGE);
                  }}
                  placeholder="Buscar en tu colección"
                  aria-label="Buscar en tu colección"
                  enterKeyHint="search"
                  autoComplete="off"
                  autoCorrect="off"
                  className="h-10 w-full appearance-none rounded-full bg-fill-subtle px-4 text-body text-paper outline-none ring-1 ring-inset ring-transparent transition-shadow placeholder:text-content-muted focus:ring-line-strong max-md:h-11 [&::-webkit-search-cancel-button]:hidden"
                />
              </div>
            )}

            {shown.length > 0 ? (
              <ul className={`grid grid-cols-3 gap-x-3 gap-y-4 px-5 pb-6 md:grid-cols-4 ${records.length > 8 ? "" : "pt-5"}`}>
                {shown.slice(0, count).map((v, i) => {
                  const at = chosen.indexOf(v.id);
                  return (
                    <li key={v.id}>
                      <PickTile
                        cover={coverFor(v)}
                        title={v.title}
                        artist={cleanArtist(v.artist)}
                        mark={at >= 0 ? at + 1 : null}
                        waiting={waiting === v.id}
                        eager={i < 12}
                        onToggle={(rect) => toggle(v.id, rect)}
                      />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 px-5 py-14 text-center">
                <p className="text-sub text-content-muted">
                  No tienes nada con «<span className="break-words text-paper">{query.trim()}</span>»
                </p>
                <Button size="sm" onClick={() => setQuery("")}>
                  Ver toda tu colección
                </Button>
              </div>
            )}
            {count < shown.length && <More key={count} onReach={() => setCount((n) => n + PAGE)} />}

            {/* el resultado, siempre a mano: los tres sitios y guardar */}
            <div className="sticky bottom-0 z-10 mb-[calc(-1*var(--safe-bottom))] mt-auto flex items-center gap-4 border-t border-line bg-surface-raised px-5 pb-[calc(0.875rem+var(--safe-bottom))] pt-3.5 md:bg-ink">
              <div className="min-w-0 max-w-[212px] flex-1">
                <PickSlots
                  picks={chosen.flatMap((id) => {
                    const v = byId.get(id);
                    return v ? [{ id, cover: coverFor(v), title: v.title, artist: cleanArtist(v.artist) }] : [];
                  })}
                  from={from}
                  replacing={Boolean(waiting)}
                  onOrder={setChosen}
                  onTake={(id) => (waiting ? swap(id, waiting) : setChosen((prev) => prev.filter((x) => x !== id)))}
                />
              </div>
              <div className="ml-auto flex shrink-0 flex-col items-end gap-2 md:flex-row md:items-center md:justify-end md:gap-4">
                <p aria-live="polite" className={`whitespace-nowrap text-right text-caption ${waiting ? "text-paper" : "text-content-muted"}`}>
                  {hint}
                </p>
                {waiting ? (
                  <Button size="sm" variant="ghost" onClick={() => setWaiting(null)}>
                    Dejarlo
                  </Button>
                ) : (
                  <Button size="sm" variant="primary" disabled={!changed} loading={busy} onClick={() => void save()}>
                    Guardar
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </Sheet>
      <Confirm
        open={open && leaving}
        onClose={() => setLeaving(false)}
        title="No has guardado los cambios"
        body="Tus favoritos se quedarán como estaban."
        cancelLabel="Seguir"
        confirmLabel="Salir sin guardar"
        onConfirm={onClose}
      />
    </>
  );
}

/** El final de lo que se ha pintado: al acercarse, llegan más. */
function More({ onReach }: { onReach: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const reach = useRef(onReach);
  useEffect(() => {
    reach.current = onReach;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const seen = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && reach.current(), {
      root: el.closest(".scroll-y"),
      rootMargin: "600px 0px",
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return <div ref={ref} aria-hidden className="h-px" />;
}
