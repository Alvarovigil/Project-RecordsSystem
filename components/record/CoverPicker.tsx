"use client";

import { useEffect, useRef, useState } from "react";
import Sheet from "@/components/ui/Sheet";
import { coverFor } from "@/lib/cover";
import type { CoverOption } from "@/app/api/discogs/covers/route";
import { distinctCovers } from "@/lib/editions-client";
import type { Vinyl } from "@/lib/types";

import RetryImg from "@/components/ui/RetryImg";

/**
 * Cambiar la portada por la que de verdad tienes en las manos.
 *
 * El catálogo elige una imagen por ti y a veces no es la tuya: la edición
 * española lleva otra foto, la reedición cambió el color, o la ficha guarda un
 * escaneo torcido. Cuando eso pasa, la pantalla del disco describe un objeto
 * que no es el que tienes — y en una aplicación cuyo tema es precisamente el
 * objeto, eso no es un detalle.
 *
 * Aquí salen las distintas que existen, una de cada, y aparte las demás fotos
 * de tu edición. Se elige una y se queda. Nada de subir una foto propia,
 * todavía: casi siempre la buena ya existe en algún sitio, y elegir de una
 * cuadrícula cuesta un toque.
 */
export default function CoverPicker({
  open,
  onClose,
  vinyl,
  onChoose,
}: {
  open: boolean;
  onClose: () => void;
  vinyl: Vinyl;
  onChoose: (url: string) => void;
}) {
  const [found, setFound] = useState<{ fronts: (CoverOption & { mine: boolean })[]; all: CoverOption[]; inside: CoverOption[] } | null>(null);
  /** también las repetidas: otra foto de la misma portada */
  const [every, setEvery] = useState(false);
  const current = coverFor(vinyl);
  const shown = useRef(current);
  useEffect(() => {
    shown.current = current;
  });

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setFound(null);
    setEvery(false);
    const q = new URLSearchParams();
    if (vinyl.discogsId) q.set("id", String(vinyl.discogsId));
    if (vinyl.artist) q.set("artist", vinyl.artist);
    if (vinyl.title) q.set("album", vinyl.title);
    fetch(`/api/discogs/covers?${q}`)
      .then((r) => r.json())
      .then(async ({ covers = [] }: { covers?: CoverOption[] }) => {
        const { fronts, all } = await distinctCovers(covers.filter((c) => !c.inside), shown.current);
        if (alive) setFound({ fronts, all, inside: covers.filter((c) => c.inside) });
      })
      .catch(() => alive && setFound({ fronts: [], all: [], inside: [] }));
    return () => {
      alive = false;
    };
  }, [open, vinyl.discogsId, vinyl.artist, vinyl.title]);

  const choose = (url: string) => {
    onChoose(url);
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Cambiar la portada" subtitle={vinyl.title} size="tall" width={460} done>
      <div className="px-5 pb-6 pt-3">
        {found === null ? (
          <ul className={GRID} aria-label="Buscando portadas">
            {Array.from({ length: 9 }).map((_, i) => (
              <li key={i} className="skeleton aspect-square rounded-[3px]" />
            ))}
          </ul>
        ) : found.fronts.length + found.inside.length === 0 ? (
          <p className="py-8 text-sub text-content-muted">No hemos encontrado otras portadas de este disco.</p>
        ) : (
          <>
            {found.fronts.length === 1 && found.fronts[0].mine && (
              <p className="pb-4 text-sub text-content-muted">Todas las ediciones llevan esta portada.</p>
            )}
            <ul className={GRID}>
              {(every ? found.all : found.fronts).map((c) => (
                <Choice
                  key={c.url}
                  cover={c}
                  on={every ? current === c.url : found.fronts.some((o) => o.mine && o.url === c.url)}
                  onChoose={choose}
                />
              ))}
            </ul>
            {!every && found.all.length > found.fronts.length && (
              <button
                onClick={() => setEvery(true)}
                className="pressable mt-4 h-11 w-full rounded-full border border-line-strong text-sub text-content-secondary hover:text-paper"
              >
                Ver las {found.all.length} fotos
              </button>
            )}
            {found.inside.length > 0 && (
              <>
                <h3 className="pb-3 pt-7 text-sub text-content-secondary">Otras fotos de tu edición</h3>
                <ul className={GRID}>
                  {found.inside.map((c) => (
                    <Choice key={c.url} cover={c} on={current === c.url} onChoose={choose} />
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}

const GRID = "grid grid-cols-3 gap-2.5";

function Choice({ cover, on, onChoose }: { cover: CoverOption; on: boolean; onChoose: (url: string) => void }) {
  return (
    <li>
      <button
        onClick={() => onChoose(cover.url)}
        aria-pressed={on}
        aria-label={cover.label || "Foto de tu edición"}
        className="pressable block w-full text-left"
      >
        <span className="relative block">
          <RetryImg
            src={cover.url}
            alt=""
            loading="lazy"
            className={`aspect-square w-full rounded-[3px] bg-fill object-cover transition ${
              on ? "ring-2 ring-paper ring-offset-2 ring-offset-surface-raised" : ""
            }`}
          />
          {on && (
            <span className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-paper text-ink">
              <svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden>
                <path d="M2.5 7.4 L5.6 10.5 L11.5 3.8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          )}
        </span>
        {/* de qué edición sale: sin eso, la elección es a ojo */}
        {cover.label && <span className="mt-1.5 block truncate text-caption text-content-muted">{cover.label}</span>}
      </button>
    </li>
  );
}
