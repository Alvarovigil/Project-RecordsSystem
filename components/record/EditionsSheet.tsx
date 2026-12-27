"use client";

import { countryLabel } from "@/lib/doors";
import { useEffect, useMemo, useState } from "react";
import Sheet from "@/components/ui/Sheet";
import { Spinner } from "@/components/ui/Button";
import RetryImg from "@/components/ui/RetryImg";
import { useToast } from "@/components/ui/Toast";
import { haptic } from "@/lib/platform";
import type { Vinyl } from "@/lib/types";
import { SmallSleeve } from "@/components/record/Disc";
import Segmented from "@/components/ui/Segmented";
import type { Edition, Editions } from "@/lib/editions";
import { colourIn, discsIn, isAnotherCover, loadEditions } from "@/lib/editions-client";
import { coverFor } from "@/lib/cover";

/**
 * «¿Cuál es la tuya?»: las ediciones del mismo álbum, para quedarte con la
 * que tienes en las manos.
 *
 * Cada fila enseña su funda y su vinilo, del color que es, y dice lo que se
 * mira en una tienda para reconocer una prensada: año y país, formato, sello y
 * número. La tuya, la primera. Tocar otra la cambia; el aviso trae «Deshacer».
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
  /** resuelve a si se ha cambiado de verdad; `cover`, si esa edición lleva otra portada */
  onChoose: (next: Vinyl, cover?: string) => Promise<boolean>;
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
  onChoose: (next: Vinyl, cover?: string) => Promise<boolean>;
}) {
  const toast = useToast();
  const [state, setState] = useState<{ all: Editions | null } | null>(null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | "colour">("all");
  const [busy, setBusy] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    void loadEditions(discogsId).then((all) => alive && setState({ all }));
    return () => {
      alive = false;
    };
  }, [discogsId]);

  const rows = useMemo(() => {
    const all = (state?.all?.editions ?? []).map((e) => {
      const colour = colourIn(e);
      const country = countryLabel(e.country);
      const words = [e.year, e.country, country, e.label, e.catno, e.format, colour, ...e.pressings.map((p) => p.text)];
      return { e, colour, country, discs: discsIn(e), words: words.join(" ").toLowerCase() };
    });
    return [...all.filter((r) => r.e.id === discogsId), ...all.filter((r) => r.e.id !== discogsId)];
  }, [state, discogsId]);
  const coloured = rows.filter((r) => r.colour).length;

  const shown = useMemo(() => {
    const asked = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return rows.filter((r) => (kind === "all" || r.colour) && asked.every((w) => r.words.includes(w)));
  }, [rows, query, kind]);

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
      const next = payload.vinyl as Vinyl;
      // si esa edición lleva otra portada, se enseña la suya y no la del álbum
      const other = e.cover && e.thumb && (await isAnotherCover(e.thumb, coverFor(next)));
      if (await onChoose(next, other ? e.cover! : undefined)) onClose();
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

  if (!state.all) {
    return (
      <p className="px-5 py-8 text-sub leading-relaxed text-content-muted">
        El catálogo no contesta ahora mismo. Prueba en un rato.
      </p>
    );
  }

  return (
    <div className="pb-4">
      {rows.length > 6 && (
        <div className="space-y-3 px-5 pb-3 pt-3">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Color, año, país o sello"
            aria-label="Buscar entre las ediciones"
            enterKeyHint="search"
            className="h-11 w-full rounded-full border border-line-strong bg-transparent px-4 text-body text-paper outline-none transition-colors placeholder:text-content-muted focus:border-line-focus"
          />
          <div className="flex items-center justify-between gap-3">
            <p className="px-1 text-caption text-content-muted" aria-live="polite">
              {shown.length !== rows.length
                ? `${shown.length} de ${rows.length}`
                : state.all.total > rows.length
                  ? `${rows.length} de las ${state.all.total} ediciones`
                  : `${rows.length} ediciones en vinilo`}
            </p>
            {coloured > 0 && coloured < rows.length && (
              <Segmented
                size="sm"
                segments={[
                  { value: "all", label: "Todas" },
                  { value: "colour", label: "De color", count: coloured },
                ]}
                value={kind}
                onChange={setKind}
              />
            )}
          </div>
        </div>
      )}

      {shown.length === 0 ? (
        <p className="px-5 py-6 text-sub text-content-muted">Ninguna coincide. Prueba con el color, el año o el país.</p>
      ) : (
        <ul className="divide-y divide-line">
          {shown.map(({ e, colour, country, discs }) => {
            const mine = e.id === discogsId;
            return (
              <li key={e.id} className="edition-row">
                <button
                  onClick={() => choose(e)}
                  disabled={mine || busy !== null}
                  aria-current={mine ? "true" : undefined}
                  className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition-colors enabled:hover:bg-fill-subtle disabled:cursor-default"
                >
                  <SmallSleeve discs={discs}>
                    <span className="block aspect-square overflow-hidden rounded-[2px] bg-surface-raised">
                      {e.thumb && <RetryImg src={e.thumb} alt="" loading="lazy" className="h-full w-full object-cover" />}
                    </span>
                  </SmallSleeve>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body text-paper">
                      {[e.year ?? "Sin fecha", country].filter(Boolean).join(" · ")}
                    </span>
                    <span className="block truncate text-sub text-content-secondary">
                      {[colour, e.format].filter(Boolean).join(" · ")}
                    </span>
                    <span className="block truncate text-caption text-content-muted">
                      {[e.label, e.catno].filter(Boolean).join(" · ") || "Sello desconocido"}
                    </span>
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
