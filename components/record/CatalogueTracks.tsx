"use client";

import { useEffect, useMemo, useState } from "react";
import Tracklist from "@/components/mobile/Tracklist";
import type { CatalogueItem } from "@/components/CatalogueSheet";
import { useDevice } from "@/hooks/useDevice";
import { catalogueSound } from "@/lib/catalogue-sound";
import { loadSpecs } from "@/lib/specs-client";
import type { Track } from "@/lib/types";

/**
 * Las canciones de un disco que todavía no es tuyo.
 *
 * Es lo primero que se mira antes de comprarlo. Vienen con la ficha técnica
 * (la misma petición, compartida), y si no las hay no se enseña nada: el error
 * ya lo cuenta la ficha.
 */
export default function CatalogueTracks({
  item,
  artist,
  title,
}: {
  item: CatalogueItem;
  artist: string;
  title: string;
}) {
  const { isPhone } = useDevice();
  const [found, setFound] = useState<{ id: number; tracks: Track[] } | null>(null);
  const { id } = item;
  const album = Boolean(item.album);
  useEffect(() => {
    let alive = true;
    void loadSpecs(id, album).then((a) => {
      if (alive && "specs" in a) setFound({ id, tracks: a.specs.tracklist ?? [] });
    });
    return () => {
      alive = false;
    };
  }, [id, album]);

  const tracks = found?.id === id ? found.tracks : null;
  const vinyl = useMemo(
    () => tracks && { ...catalogueSound(item, artist, title), tracklist: tracks },
    [tracks, item, artist, title],
  );
  if (!vinyl?.tracklist.length) return null;
  return (
    <div className="mb-2.5">
      <Tracklist vinyl={vinyl} spread={!isPhone} />
    </div>
  );
}
