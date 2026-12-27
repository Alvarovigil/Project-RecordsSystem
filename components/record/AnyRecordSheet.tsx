"use client";

import RecordSheet from "@/components/mobile/RecordSheet";
import { useLibrary } from "@/hooks/useLibrary";
import { usePlaybackContext } from "@/lib/playback-context";
import type { Vinyl } from "@/lib/types";

/**
 * La ficha de un disco cualquiera, abierta desde donde no se tiene a mano la
 * biblioteca: lo que suena, o un disco al que se llega desde otro.
 */
export default function AnyRecordSheet({
  vinyl,
  onClose,
  back,
}: {
  vinyl: Vinyl;
  onClose: () => void;
  back?: { title: string; onBack: () => void };
}) {
  const lib = useLibrary();
  const audio = usePlaybackContext();
  return (
    <RecordSheet
      vinyl={vinyl}
      onClose={onClose}
      back={back}
      canEdit={false}
      collections={lib.lists.map((l) => ({
        id: l.id,
        name: l.title,
        vinylIds: lib.idsOf(l.id),
        kind: l.kind,
      }))}
      activeListId=""
      playing={audio.playing && audio.nowPlaying?.id === vinyl.id}
      onTogglePlay={(v) => (audio.nowPlaying?.id === v.id ? audio.toggleCurrent() : audio.play(v))}
      onAddTo={(listId, v) => lib.saveToList(v, listId)}
      onRemoveFromActive={() => {}}
      onRemoveFromList={(listId, v) => void lib.removeFromList(listId, v.id)}
      onDelete={() => {}}
    />
  );
}
