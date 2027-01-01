"use client";

import type { MouseEvent } from "react";
import Link from "@/components/ui/LayerLink";
import ArtistCard from "@/components/record/ArtistCard";
import KeepIt from "@/components/sonando/KeepIt";
import FadeImage from "@/components/ui/FadeImage";
import { leaveLayers } from "@/hooks/useBackToClose";
import { artistSlug, cleanArtist } from "@/lib/artist";
import { go } from "@/lib/go";

/** lo que hay que saber de una canción para contarla, esté o no en la colección */
export type HeardSong = {
  /** vacío si solo se sabe el disco */
  title: string;
  artist: string;
  album: string;
  cover: string | null;
  year?: number;
  /** «Cara A, 2 de 5» */
  side?: string;
  /** su disco en la colección o en el catálogo; sin él no hay ficha a la que ir */
  record?: { id: string; discogsId: number | null };
};

/**
 * «Más información»: qué suena, de qué disco es y de quién.
 *
 * Con un disco tuyo lleva a su ficha. Con uno que no tienes ofrece guardarlo.
 */
export default function SongPanel({
  song,
  when,
  unsure,
  owned = 0,
  onLeave,
}: {
  song: HeardSong;
  /** cuándo: «Suena ahora», «Hoy, 21:40» */
  when: string;
  /** no se sabe si sigue siendo ella */
  unsure?: boolean;
  /** discos suyos en la colección */
  owned?: number;
  /** justo antes de irse a otra pantalla */
  onLeave: () => void;
}) {
  /* Un enlace de aquí sale de «Sonando»: antes se cierran las capas y se deja
     dicho, en la entrada del historial, que «atrás» vuelve a esta pantalla. */
  const follow = (e: MouseEvent) => {
    const link = (e.target as Element).closest("a");
    const href = link?.getAttribute("href");
    if (!href?.startsWith("/") || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    // `leave` no cierra «Sonando»: sigue a la vista hasta que llega la otra
    leaveLayers(() => {
      onLeave();
      go(href, { from: link });
    });
  };
  const { title, artist, album, cover, year, side, record } = song;
  const disc = (
    <>
      <span className="h-24 w-24 shrink-0 overflow-hidden rounded-[3px] bg-fill">
        {cover && <FadeImage src={cover} eager className="h-full w-full" imgClassName="object-cover" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="label block text-content-faint">Disco</span>
        <span className="mt-1.5 line-clamp-2 block text-heading font-medium text-paper">{album}</span>
        {year ? <span className="mt-0.5 block text-sub text-content-secondary">{year}</span> : null}
        {record && <span className="mt-1.5 block text-sub text-content-secondary transition-colors group-hover:text-paper">Ver el disco</span>}
      </span>
    </>
  );

  return (
    <div onClickCapture={follow}>
      <div aria-live="polite" className={`transition-opacity duration-slow ${unsure ? "opacity-55" : ""}`}>
        <p className="label text-content-muted">{when}</p>
        <h2 className="mt-3 text-balance text-display font-medium text-paper">{title || album}</h2>
        <p className="mt-2 text-body text-content-secondary">{artist}</p>
        {side && <p className="mt-1 text-sub text-content-muted">{side}</p>}
      </div>
      {!record && <KeepIt song={song} />}
      <div className="mt-8 space-y-2.5">
        {record ? (
          <Link href={`/disco/${record.id}`} className="pressable group flex items-center gap-4 rounded-lg bg-fill-subtle p-5">
            {disc}
          </Link>
        ) : (
          <div className="flex items-center gap-4 rounded-lg bg-fill-subtle p-5">{disc}</div>
        )}
        <ArtistCard key={artistSlug(cleanArtist(artist))} artist={artist} discogsId={record?.discogsId ?? null} cover={cover ?? "/sleeve-vacio.jpg"} owned={owned} />
      </div>
    </div>
  );
}
