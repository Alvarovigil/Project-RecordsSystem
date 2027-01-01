"use client";

import type { TileCorner } from "@/components/record/RecordGrid";
import type { CatalogueItem } from "@/components/CatalogueSheet";
import type { useLibrary } from "@/hooks/useLibrary";
import { useEntryGate, useIsVisitor } from "@/hooks/useSession";
import { useToast } from "@/components/ui/Toast";
import { usePlaybackContext } from "@/lib/playback-context";
import { catalogueSound } from "@/lib/catalogue-sound";
import { recordIdOf } from "@/lib/track-sound";
import { coverFor } from "@/lib/cover";
import type { Vinyl } from "@/lib/types";
import { useState } from "react";

/** escuchar, para cualquier cuadrícula: qué suena y qué hace su botón */
export function useTileSound() {
  const audio = usePlaybackContext();
  const { nowPlaying, playing, loading } = audio;
  const soundingId = nowPlaying ? recordIdOf(nowPlaying.id) : undefined;
  const props = (v: Vinyl) => ({
    sounding: soundingId === v.id,
    playing,
    loading,
    dim: Boolean(nowPlaying) && soundingId !== v.id,
    onPlay: audio.canPlay(v)
      ? () => (soundingId === v.id ? audio.toggleCurrent() : audio.toggle(v))
      : undefined,
  });
  return {
    of: props,
    /** un disco del catálogo: su fragmento se busca al pulsar */
    ofItem: (item: CatalogueItem, artist: string, title: string) =>
      props(catalogueSound(item, artist, title)),
  };
}

/**
 * Guardar en Mi Colección desde la portada de un disco de otra persona.
 *
 * Con la biblioteca de la propia pantalla: cada `useLibrary` lleva su cuenta, y
 * con otra la ficha del disco no se enteraría de lo guardado aquí.
 */
export function useTileSave(lib: ReturnType<typeof useLibrary>) {
  const home = lib.lists.find((l) => l.kind === "collection" && !l.sharedBy);
  const mine = home && { id: home.id, name: home.title, vinylIds: lib.idsOf(home.id) };
  const visitor = useIsVisitor();
  const gate = useEntryGate();
  const [busy, setBusy] = useState<string | null>(null);

  return (v: Vinyl): TileCorner | null => {
    if (!visitor && mine?.vinylIds.includes(v.id)) return { kind: "owned" };
    return {
      kind: "save",
      label: visitor ? `Guardar ${v.title}` : `Guardar ${v.title} en ${mine?.name ?? "Mi Colección"}`,
      busy: busy === v.id,
      off: visitor,
      onClick: () => {
        if (gate("guardar este disco") || !mine || busy) return;
        setBusy(v.id);
        // si falla, useLibrary ya lo dice, con «Reintentar»
        void lib
          .saveToList(v, mine.id)
          .finally(() => setBusy(null));
      },
    };
  };
}
