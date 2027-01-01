"use client";

import { useMemo, useState } from "react";
import LayerLink from "@/components/ui/LayerLink";
import Rail from "@/components/ui/Rail";
import Sheet from "@/components/ui/Sheet";
import { Cover } from "@/components/ui/Avatar";
import { coverFor } from "@/lib/cover";
import { artistDoors, genreDoors } from "@/lib/doors";
import { haptic } from "@/lib/platform";
import type { Vinyl } from "@/lib/types";

/**
 * Las puertas de la cuadrícula: «Artistas» y los géneros.
 *
 * La estantería es para recorrer; la cuadrícula, para encontrar. Con muchos
 * discos, lo que se busca casi siempre es «lo que tengo de rock» o «lo que
 * tengo de Rosalía». Una fila de chapas encima: los géneros filtran aquí
 * mismo, y «Artistas» abre la lista de los que tienes, cada uno con la puerta
 * a su página.
 *
 * Solo aparece cuando hay algo que separar: con pocos discos, o todos del
 * mismo género, una fila de chapas es ruido.
 */
export const DOORS_FROM = 8;

export function useGenreFilter(vinilos: Vinyl[]) {
  const [genre, setGenre] = useState<string | null>(null);
  const doors = useMemo(() => genreDoors(vinilos), [vinilos]);
  // si el género elegido ya no está en este rack, se ve todo
  const active = genre && doors.some((d) => d.key === genre) ? genre : null;
  const shown = useMemo(
    () => (active ? vinilos.filter((v) => v.genre?.trim() === active) : vinilos),
    [vinilos, active],
  );
  return { genre: active, setGenre, doors, shown };
}

export default function CollectionDoors({
  vinilos,
  genre,
  onGenre,
  doors,
}: {
  vinilos: Vinyl[];
  genre: string | null;
  onGenre: (g: string | null) => void;
  doors: ReturnType<typeof genreDoors>;
}) {
  const [artistsOpen, setArtistsOpen] = useState(false);
  const artists = useMemo(() => artistDoors(vinilos), [vinilos]);
  const showGenres = doors.length >= 2;
  const showArtists = artists.length >= 3;
  if (vinilos.length < DOORS_FROM || (!showGenres && !showArtists)) return null;

  const pick = (g: string | null) => {
    haptic("tick");
    onGenre(g);
  };

  return (
    <>
      {/* el carril sale hasta el borde de la pantalla: la cuadrícula tiene 1rem */}
      {/* 4 px de más por arriba y por abajo: el dedo tiene 44 aunque la chapa
          mida 36, y el carril recorta lo que se salga de él */}
      <div className="-mt-1 mb-4" style={{ "--page-pad": "1rem" } as React.CSSProperties}>
        <Rail label="Filtros" className="flex gap-2" arrowTop="50%">
          {showArtists && (
            <li className="shrink-0 py-1">
              <button
                onClick={() => setArtistsOpen(true)}
                className="pressable hit-y flex h-9 items-center gap-1.5 rounded-full border border-line-strong px-3.5 text-sub text-content transition-colors hover:border-line-focus"
              >
                Artistas
                <span className="text-content-muted">{artists.length}</span>
                <svg width="6" height="10" viewBox="0 0 7 12" fill="none" aria-hidden className="ml-0.5 text-content-muted">
                  <path d="M1 1l5 5-5 5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </li>
          )}
          {showGenres && (
            <>
              <Chip on={genre === null} onClick={() => pick(null)} label="Todo" count={vinilos.length} />
              {doors.map((d) => (
                <Chip
                  key={d.key}
                  on={genre === d.key}
                  onClick={() => pick(genre === d.key ? null : d.key)}
                  label={d.label}
                  count={d.count}
                />
              ))}
            </>
          )}
        </Rail>
      </div>

      <Sheet
        open={artistsOpen}
        onClose={() => setArtistsOpen(false)}
        title="Artistas"
        subtitle={`${artists.length} en estos discos`}
        size="tall"
        width={420}
      >
        <ul className="py-2">
          {artists.map((a) => (
            <li key={a.slug}>
              <LayerLink
                href={`/artista/${a.slug}`}
                known={{ name: a.name }}
                onNavigate={() => setArtistsOpen(false)}
                className="flex items-center gap-3.5 px-5 py-2.5 transition-colors hover:bg-fill-subtle"
              >
                <span className="w-11 shrink-0">
                  <Cover vinyl={a.cover} src={coverFor(a.cover)} className="rounded-[3px]" />
                </span>
                <span className="min-w-0 flex-1 truncate text-body text-paper">{a.name}</span>
                <span className="shrink-0 text-sub text-content-muted">
                  {a.count === 1 ? "1 disco" : `${a.count} discos`}
                </span>
              </LayerLink>
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}

function Chip({ on, onClick, label, count }: { on: boolean; onClick: () => void; label: string; count: number }) {
  return (
    <li className="shrink-0 py-1">
      <button
        onClick={onClick}
        aria-pressed={on}
        className={`pressable hit-y flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sub transition-colors ${
          on ? "bg-paper text-ink" : "bg-fill text-content hover:bg-fill-strong"
        }`}
      >
        {label}
        <span className={on ? "text-ink/60" : "text-content-muted"}>{count}</span>
      </button>
    </li>
  );
}
