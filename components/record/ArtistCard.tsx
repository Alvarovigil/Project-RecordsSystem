"use client";

import Link from "@/components/ui/LayerLink";
import { useEffect, useState } from "react";
import FadeImage from "@/components/ui/FadeImage";
import { artistSlug, cleanArtist, isNobody } from "@/lib/artist";
import { getArtist } from "@/lib/artist-cache";

/**
 * Quién lo firma, con su cara.
 *
 * El artista era una palabra pequeña junto a la funda. Aquí es una puerta: su
 * foto a un lado, fundida con la tarjeta, su nombre grande y cuántos discos
 * suyos tienes. Mientras llega la foto, o si no la hay, está la portada
 * difuminada: la tarjeta mide lo mismo siempre y nada salta.
 */
export default function ArtistCard({
  artist,
  discogsId,
  cover,
  owned = 0,
}: {
  artist: string;
  discogsId: number | null;
  cover: string;
  /** discos suyos en tu colección */
  owned?: number;
}) {
  const name = cleanArtist(artist);
  const [photo, setPhoto] = useState<{ of: string; src: string } | null>(null);
  const known = Boolean(name) && !isNobody(name);

  useEffect(() => {
    if (!known) return;
    let alive = true;
    void getArtist(name, discogsId).then((d) => {
      if (alive && d.artist?.image) setPhoto({ of: name, src: d.artist.image });
    });
    return () => {
      alive = false;
    };
  }, [known, name, discogsId]);

  if (!known) return null;
  const portrait = photo?.of === name ? photo.src : null;

  return (
    <Link
      href={`/artista/${artistSlug(name)}`}
      known={{ name }}
      className="pressable group relative flex min-h-[184px] items-end overflow-hidden rounded-lg bg-fill-subtle"
    >
      <span
        aria-hidden
        className="absolute inset-y-0 right-0 w-[62%] [mask-image:linear-gradient(to_right,transparent,black_65%)]"
      >
        <FadeImage
          src={portrait ?? cover}
          alt=""
          eager
          className="h-full w-full"
          imgClassName={`object-cover transition-[opacity,transform] duration-700 ease-out group-hover:scale-[1.03] ${
            portrait ? "object-[50%_12%]" : "scale-125 opacity-50 blur-2xl"
          }`}
        />
      </span>
      <span className="relative block w-[68%] p-5">
        <span className="label block text-content-faint">Artista</span>
        <span className="mt-1.5 line-clamp-2 block text-title font-medium leading-tight text-paper">
          {name}
        </span>
        <span className="mt-1.5 flex items-center gap-1.5 text-sub text-content-secondary transition-colors group-hover:text-paper">
          {owned > 1 ? `Tienes ${owned} discos suyos` : "Ver todos sus discos"}
          <svg width="7" height="11" viewBox="0 0 10 16" fill="none" aria-hidden>
            <path d="M3.2 1.5 L8 8 L3.2 14.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </span>
    </Link>
  );
}
