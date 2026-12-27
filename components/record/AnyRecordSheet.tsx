"use client";

import RecordSheet from "@/components/mobile/RecordSheet";
import { useLibrary } from "@/hooks/useLibrary";
import { useRecordActions } from "@/hooks/useRecordActions";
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
  pickOnOpen = false,
}: {
  vinyl: Vinyl;
  onClose: () => void;
  back?: { title: string; onBack: () => void };
  /** recién guardado: llega con la hoja de racks desplegada */
  pickOnOpen?: boolean;
}) {
  const lib = useLibrary();
  const audio = usePlaybackContext();
  const record = useRecordActions(lib, vinyl);
  return (
    <RecordSheet
      {...record}
      onClose={onClose}
      back={back}
      pickOnOpen={pickOnOpen}
      playing={audio.playing && audio.nowPlaying?.id === vinyl.id}
      onTogglePlay={(v) => (audio.nowPlaying?.id === v.id ? audio.toggleCurrent() : audio.play(v))}
    />
  );
}
