"use client";

import { useEffect, useMemo, useState } from "react";
import { discFor, type Disc, type LabelShot } from "@/lib/vinyl/find";
import { paperInks, type LabelPhoto } from "@/lib/vinyl/paper";
import { seedOf, tintOf, type Dressing } from "@/lib/vinyl/paint";
import { printOf } from "@/lib/vinyl/print";
import { inksFrom } from "@/lib/visuals/color";
import type { RGB } from "@/lib/visuals/types";

export type DiscOf = {
  /** la edición en el catálogo; sin ella no se sabe de qué está hecho */
  discogsId: number | null | undefined;
  /** el álbum entero, no una edición concreta */
  album?: boolean;
  cover: string;
  title: string;
  artist?: string | null;
};

/** el disco que se está mirando, listo para pintar; nada mientras no se sepa */
export function useDisc({ discogsId, album = false, cover, title, artist }: DiscOf): Dressing[] | null {
  const key = `${discogsId}:${album}`;
  const [found, setFound] = useState<{ key: string; disc: Disc; photos: (LabelPhoto | null)[] } | null>(null);
  const [inks, setInks] = useState<RGB[] | null>(null);
  const here = found?.key === key ? found : null;

  useEffect(() => {
    if (!discogsId) return;
    let alive = true;
    /* Medio segundo de espera: quien pasa discos deprisa no pregunta por todos,
       y la pantalla se abre sin nada compitiendo con ella. */
    const wait = setTimeout(async () => {
      const disc = await discFor(discogsId, album);
      if (!alive || !disc) return;
      const photos = await Promise.all(disc.labels.slice(0, 2).map((l) => l && loadLabel(l)));
      if (alive) setFound({ key, disc, photos });
    }, 500);
    return () => {
      alive = false;
      clearTimeout(wait);
    };
  }, [key, discogsId, album]);

  /* Los colores van aparte: cuando la portada buena sustituye a la miniatura, el
     disco sigue donde estaba. */
  const composed = Boolean(here && !here.photos.every(Boolean));
  useEffect(() => {
    if (!composed) return;
    let alive = true;
    void inksFrom(cover).then((i) => alive && setInks(i));
    return () => {
      alive = false;
    };
  }, [composed, cover]);

  return useMemo(() => {
    if (!here || (composed && !inks)) return null;
    const { disc, photos } = here;
    return disc.discs.slice(0, 2).map((d, i) => ({
      ...d,
      photo: photos[i],
      inks: photos[i] ? [] : paperInks(inks!, tintOf(d.look)),
      print: printOf({ title, artist }, disc.facts),
      seed: seedOf(String(discogsId)) + i * 11,
    }));
  }, [here, composed, inks, title, artist, discogsId]);
}

/** la foto de una galleta, si da para `across` puntos: más pequeña, la compuesta se ve mejor que un borrón */
export async function loadLabel({ src, at }: LabelShot, across = 90): Promise<LabelPhoto | null> {
  try {
    const image = new Image();
    image.src = src;
    await image.decode();
    const own = at.r * 2 * Math.min(image.naturalWidth, image.naturalHeight);
    return own < across ? null : { image, x: at.x, y: at.y, r: at.r };
  } catch {
    return null;
  }
}
