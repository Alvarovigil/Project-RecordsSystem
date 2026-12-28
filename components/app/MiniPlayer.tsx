"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import PlayerBar from "@/components/app/PlayerBar";
import CatalogueSheet from "@/components/CatalogueSheet";
import AnyRecordSheet from "@/components/record/AnyRecordSheet";
import { useToast } from "@/components/ui/Toast";
import { useCatalogueSave } from "@/hooks/useCatalogueSave";
import { useDevice } from "@/hooks/useDevice";
import { useLibrary } from "@/hooks/useLibrary";
import { isCatalogueSound, itemOfSound } from "@/lib/catalogue-sound";
import { usePlaybackContext } from "@/lib/playback-context";
import { askRecord, useRecordLayers } from "@/lib/record-layer";
import { recordIdOf } from "@/lib/track-sound";
import type { Vinyl } from "@/lib/types";

/**
 * The player that follows you around.
 *
 * Hidden on the desktop shelf, where the transport is part of the scene — two
 * sets of controls for the same sound is worse than one — unless something is
 * open over it and covers that transport.
 *
 * On a phone it rides above the tab bar; on a desktop it closes the window.
 * Either way it publishes its height as `--player-h`, so every scrolling
 * surface can end above it. Con un disco abierto, en escritorio se queda en su
 * sitio por encima del fondo oscuro; en el teléfono la ficha ocupa la pantalla
 * y lleva la suya al pie (RecordScreen).
 */
export default function MiniPlayer({
  shelf,
}: {
  /** la estantería de una pantalla que no es la colección: lleva sus propios mandos */
  shelf?: boolean;
} = {}) {
  const { nowPlaying, silent } = usePlaybackContext();
  const toast = useToast();
  useEffect(() => {
    if (silent)
      toast.show(
        silent.later
          ? `Ahora mismo no se puede escuchar ${silent.title}. Prueba otra vez`
          : `No hay fragmento de ${silent.title}`,
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [silent]);
  const pathname = usePathname();
  const { isPhone } = useDevice();
  const { over, asked, pick } = useRecordLayers();

  const onShelf =
    !isPhone && !over && (shelf || pathname.startsWith("/coleccion") || pathname.startsWith("/demo"));
  const visible = Boolean(nowPlaying) && !onShelf;

  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty("--player-h", visible ? "var(--player-bar)" : "0px");
    return () => root.setProperty("--player-h", "0px");
  }, [visible]);

  const close = () => askRecord(null);
  return (
    <>
      {!onShelf && (
        <PlayerBar
          className={`fixed inset-x-0 ${over && !isPhone ? "z-[75]" : "z-40"}`}
          style={{ bottom: isPhone ? "var(--tabbar-h)" : 0 }}
        />
      )}
      {/* fuera de la barra: dentro, su cristal le recortaba la pantalla.
          Y solo al pedirla, que necesita tu biblioteca */}
      {asked &&
        (isCatalogueSound(asked) ? (
          <CatalogueSound vinyl={asked} onClose={close} />
        ) : (
          <PlayingSheet vinyl={asked} pick={pick} onClose={close} />
        ))}
    </>
  );
}

/** suena uno que aún no es tuyo: su ficha es la del catálogo */
function CatalogueSound({ vinyl, onClose }: { vinyl: Vinyl; onClose: () => void }) {
  const { mine, save, saving, saved } = useCatalogueSave();
  const item = itemOfSound(vinyl);
  return (
    <CatalogueSheet
      item={item}
      onClose={onClose}
      targetName={mine?.name ?? "Mi Colección"}
      saved={Boolean(saved[item.id])}
      busy={saving === item.id}
      onSave={() => save(item)}
    />
  );
}

function PlayingSheet({ vinyl: sound, pick, onClose }: { vinyl: Vinyl; pick: boolean; onClose: () => void }) {
  const lib = useLibrary();
  // suena una canción: la ficha es la de su disco
  const id = recordIdOf(sound.id);
  const vinyl =
    id === sound.id
      ? sound
      : lib.releases.find((v) => v.id === id) ?? { ...sound, id, title: sound.album ?? sound.title };
  return <AnyRecordSheet vinyl={vinyl} pickOnOpen={pick} onClose={onClose} />;
}
