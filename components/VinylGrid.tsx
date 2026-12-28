"use client";

import { useEffect, useRef } from "react";
import { usePlaybackContext } from "@/lib/playback-context";
import type { Vinyl } from "@/lib/types";
import CollectionDoors, { useGenreFilter } from "@/components/mobile/CollectionDoors";
import RecordGrid, { RecordTile } from "@/components/record/RecordGrid";

type Props = {
  vinilos: Vinyl[];
  activeId?: string | null;
  playingId?: string | null;
  isPlaying?: boolean;
  onSelect: (v: Vinyl) => void;
  onPlay: (v: Vinyl) => void;
  /** el filtro, fuera: abrir un disco desmonta la cuadrícula y al volver sigue puesto */
  genreRef: React.RefObject<string | null>;
  /** traer este disco a la vista; si el filtro lo esconde, el filtro se quita */
  reveal?: { id: string; back?: boolean } | null;
  /** en los deseos: el sí de la esquina, y los que se están yendo */
  onAcquire?: (v: Vinyl) => void;
  acquired?: ReadonlySet<string>;
};

/**
 * Flat contact-sheet view of the collection: cover + title/artist underneath,
 * in as many columns as keep a sleeve at about 200px whatever the window. The
 * same doors as the phone's grid on top: genres filter here, «Artistas» opens
 * the list. The record that sounds is marked and everything else dims, so
 * the grid answers "what am I listening to?" at a glance.
 */
export default function VinylGrid({
  vinilos,
  activeId,
  playingId,
  isPlaying = false,
  onSelect,
  onPlay,
  genreRef,
  reveal,
  onAcquire,
  acquired,
}: Props) {
  const { canPlay } = usePlaybackContext();
  const { genre, setGenre, doors, shown } = useGenreFilter(vinilos);
  const pickGenre = (g: string | null) => {
    genreRef.current = g;
    setGenre(g);
  };

  useEffect(() => {
    if (genreRef.current) setGenre(genreRef.current);
  }, [genreRef, setGenre]);

  /* si se ha quitado de la colección no hay a dónde volver, y el filtro se queda */
  const has = useRef<(id: string) => boolean>(() => true);
  useEffect(() => {
    has.current = (id) => vinilos.some((v) => v.id === id);
  });
  useEffect(() => {
    if (!reveal || !has.current(reveal.id)) return;
    const { back } = reveal;
    const t = setTimeout(() => {
      const tile = () => document.getElementById(`grid-${reveal.id}`);
      const show = () => {
        tile()?.scrollIntoView({ behavior: back ? "auto" : "smooth", block: "center" });
        // al volver, el teclado sigue en el disco del que se viene
        if (back) tile()?.querySelector("button")?.focus({ preventScroll: true });
      };
      if (tile()) return show();
      genreRef.current = null;
      setGenre(null);
      requestAnimationFrame(show);
    }, 0);
    return () => clearTimeout(t);
  }, [reveal, genreRef, setGenre]);

  return (
    /* sin z propio: la hoja de «Artistas» sale de aquí dentro y tiene que
       quedar por encima de la barra y del reproductor */
    <div className="absolute inset-0 overflow-y-auto">
      <div className="px-gutter pb-40 pt-24">
      <CollectionDoors vinilos={vinilos} genre={genre} onGenre={pickGenre} doors={doors} />
      <RecordGrid className="pt-3" order={onAcquire && shown.map((v) => v.id).join()}>
        {shown.map((v) => (
          <RecordTile
            key={v.id}
            id={`grid-${v.id}`}
            vinyl={v}
            title={v.title}
            subtitle={v.artist}
            onOpen={() => onSelect(v)}
            onPlay={canPlay(v) ? () => onPlay(v) : undefined}
            sounding={playingId === v.id}
            playing={isPlaying}
            dim={Boolean(playingId) && playingId !== v.id}
            active={activeId === v.id}
            acquired={acquired?.has(v.id)}
            corner={onAcquire ? { kind: "confirm", label: `Ya tengo ${v.title}`, onClick: () => onAcquire(v) } : null}
          />
        ))}
      </RecordGrid>
      </div>
    </div>
  );
}
