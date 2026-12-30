"use client";

import { useEffect, useMemo, useState } from "react";
import { askForDisc } from "@/lib/vinyl/ask";
import { seedOf, tintOf, type Dressing } from "@/lib/vinyl/paint";
import { paperInks } from "@/lib/vinyl/paper";
import { printOf } from "@/lib/vinyl/print";
import { discKey, prepareDisc, prepareInks, readyDisc, readyInks, type ReadyDisc } from "@/lib/vinyl/ready";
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

/**
 * El disco que se está mirando, listo para pintar; nada mientras no se sepa. Si
 * ya se había preparado (useDiscsAhead, o porque se ha visto antes), sale desde
 * la primera vez que se pinta.
 */
export function useDisc({ discogsId, album = false, cover, title, artist }: DiscOf): Dressing[] | null {
  const key = discogsId ? discKey(discogsId, album) : "";
  const [found, setFound] = useState<{ key: string; ready: ReadyDisc } | null>(null);
  const [inks, setInks] = useState<{ key: string; of: RGB[] } | null>(null);
  if (discogsId && found?.key !== key) {
    const ready = readyDisc(discogsId, album);
    if (ready) setFound({ key, ready });
  }
  const here = found?.key === key ? found.ready : null;
  const waiting = !here;

  useEffect(() => {
    if (!discogsId || !waiting) return;
    return askForDisc(
      () => prepareDisc(discogsId, album),
      (ready) => setFound({ key, ready }),
    );
  }, [key, discogsId, album, waiting]);

  /* Los colores van aparte: cuando la portada buena sustituye a la miniatura, el
     disco sigue donde estaba. */
  const composed = Boolean(here && !here.photos.every(Boolean));
  useEffect(() => {
    if (!composed) return;
    let alive = true;
    void prepareInks(cover).then((i) => alive && setInks({ key, of: i }));
    return () => {
      alive = false;
    };
  }, [composed, cover, key]);
  const paper = (inks?.key === key ? inks.of : null) ?? (composed ? readyInks(cover) : null);

  return useMemo(() => {
    if (!here || (composed && !paper)) return null;
    const { disc, photos } = here;
    return disc.discs.slice(0, 2).map((d, i) => ({
      ...d,
      photo: photos[i],
      inks: photos[i] ? [] : paperInks(paper!, tintOf(d.look)),
      print: printOf({ title, artist }, disc.facts),
      seed: seedOf(String(discogsId)) + i * 11,
    }));
  }, [here, composed, paper, title, artist, discogsId]);
}
