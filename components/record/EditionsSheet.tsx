"use client";

import { countryLabel } from "@/lib/doors";
import { useEffect, useMemo, useState } from "react";
import Sheet from "@/components/ui/Sheet";
import { Spinner } from "@/components/ui/Button";
import RetryImg from "@/components/ui/RetryImg";
import { useToast } from "@/components/ui/Toast";
import { haptic } from "@/lib/platform";
import type { Vinyl } from "@/lib/types";
import type { Edition } from "@/app/api/discogs/editions/route";

/**
 * «¿Cuál es la tuya?»: las ediciones del mismo álbum, para quedarte con la
 * que tienes en las manos.
 *
 * Cada fila dice lo que se mira en una tienda para reconocer una prensada:
 * año y país, sello y número de catálogo, formato. Un buscador encima, porque
 * un álbum conocido tiene cien. Tocar una la cambia; el aviso trae «Deshacer».
 */
export default function EditionsSheet({
  open,
  onClose,
  vinyl,
  onChoose,
}: {
  open: boolean;
  onClose: () => void;
  vinyl: Vinyl;
  /** resuelve a si se ha cambiado de verdad */
  onChoose: (next: Vinyl) => Promise<boolean>;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="¿Cuál es la tuya?" subtitle={vinyl.title} size="tall" width={460}>
      {open && vinyl.discogsId ? (
        <EditionList discogsId={vinyl.discogsId} onClose={onClose} onChoose={onChoose} />
      ) : null}
    </Sheet>
  );
}

function EditionList({
  discogsId,
  onClose,
  onChoose,
}: {
  discogsId: number;
  onClose: () => void;
  onChoose: (next: Vinyl) => Promise<boolean>;
}) {
  const toast = useToast();
  const [state, setState] = useState<{ editions: Edition[]; failed: boolean } | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/discogs/editions?id=${discogsId}`)
      .then((r) => r.json())
      .then((d: { editions?: Edition[]; unavailable?: boolean }) => {
        if (alive) setState({ editions: d.editions ?? [], failed: Boolean(d.unavailable) });
      })
      .catch(() => alive && setState({ editions: [], failed: true }));
    return () => {
      alive = false;
    };
  }, [discogsId]);

  const shown = useMemo(() => {
    const all = state?.editions ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter((e) =>
      [e.year, e.country, e.label, e.catno, e.format].some((f) => f?.toLowerCase().includes(q)),
    );
  }, [state, query]);

  const choose = async (e: Edition) => {
    if (e.id === discogsId || busy !== null) return;
    haptic("tick");
    setBusy(e.id);
    try {
      const res = await fetch("/api/discogs/release", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ releaseId: e.id }),
      });
      const payload = await res.json();
      if (!payload.vinyl) throw new Error(payload.message ?? "");
      if (await onChoose(payload.vinyl as Vinyl)) onClose();
    } catch (err) {
      const why = err instanceof Error && err.message ? err.message : null;
      toast.show(why ?? "No se ha podido cambiar la edición.", { tone: "error" });
    } finally {
      setBusy(null);
    }
  };

  if (!state) {
    return (
      <div className="flex h-40 items-center justify-center text-content-muted" aria-label="Cargando ediciones">
        <Spinner size={16} />
      </div>
    );
  }

  if (state.failed || state.editions.length === 0) {
    return (
      <p className="px-5 py-8 text-sub leading-relaxed text-content-muted">
        El catálogo no contesta ahora mismo. Prueba en un rato.
      </p>
    );
  }

  return (
    <div className="pb-4">
      {state.editions.length > 6 && (
        <div className="px-5 pb-2 pt-3">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Año, país, sello o número"
            aria-label="Buscar entre las ediciones"
            enterKeyHint="search"
            className="h-11 w-full rounded-full border border-line-strong bg-transparent px-4 text-body text-paper outline-none transition-colors placeholder:text-content-muted focus:border-line-focus"
          />
          <p className="mt-2 px-1 text-caption text-content-muted">
            {shown.length === state.editions.length
              ? `${state.editions.length} ediciones en vinilo`
              : `${shown.length} de ${state.editions.length}`}
          </p>
        </div>
      )}

      {shown.length === 0 ? (
        <p className="px-5 py-6 text-sub text-content-muted">Ninguna coincide. Prueba con el año o el país.</p>
      ) : (
        <ul className="divide-y divide-line">
          {shown.map((e) => {
            const mine = e.id === discogsId;
            return (
              <li key={e.id}>
                <button
                  onClick={() => choose(e)}
                  disabled={mine || busy !== null}
                  aria-current={mine ? "true" : undefined}
                  className="flex w-full items-center gap-3.5 px-5 py-3 text-left transition-colors hover:bg-fill-subtle disabled:cursor-default"
                >
                  <span className="h-12 w-12 shrink-0 overflow-hidden rounded-[3px] bg-fill">
                    {e.thumb && <RetryImg src={e.thumb} alt="" className="h-full w-full object-cover" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body text-paper">
                      {[e.year ?? "Sin fecha", countryLabel(e.country)].filter(Boolean).join(" · ")}
                    </span>
                    <span className="block truncate text-sub text-content-secondary">
                      {[e.label, e.catno].filter(Boolean).join(" · ") || "Sello desconocido"}
                    </span>
                    {e.format && <span className="block truncate text-caption text-content-muted">{e.format}</span>}
                  </span>
                  {mine ? (
                    <span className="shrink-0 rounded-full bg-paper px-2.5 py-1 text-caption font-medium text-ink">La tuya</span>
                  ) : busy === e.id ? (
                    <Spinner />
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
