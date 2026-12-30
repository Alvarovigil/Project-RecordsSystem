"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import RecordSheet from "@/components/mobile/RecordSheet";
import { RecordLoadingPhone } from "@/components/record/RecordLoading";
import { useDevice } from "@/hooks/useDevice";
import { useRecordActions } from "@/hooks/useRecordActions";
import { useCatalogueSave } from "@/hooks/useCatalogueSave";
import { useHydrated } from "@/hooks/useHydrated";
import { useRepository } from "@/hooks/useRepository";
import { useIsVisitor } from "@/hooks/useSession";
import { usePlaybackContext } from "@/lib/playback-context";
import { previousPath } from "@/lib/nav-history";
import type { Vinyl } from "@/lib/types";

/** Lo que el servidor sabe de un disco del catálogo común. */
export type PublicRecord = {
  slug: string;
  discogsId: number | null;
  title: string;
  artist: string;
  year: number | null;
  genre: string | null;
  label: string | null;
  country: string | null;
  cover: string | null;
};

const asVinyl = (r: PublicRecord): Vinyl => ({
  id: r.slug,
  title: r.title,
  artist: r.artist,
  year: r.year ?? 0,
  genre: r.genre ?? "",
  label: r.label ?? "",
  country: r.country ?? "",
  palette: [],
  discogsId: r.discogsId,
  cover: r.cover,
  previewUrl: null,
  tracklist: [],
});

/**
 * La página pública de un disco (/disco/<slug>).
 *
 * Es la misma pantalla que se abre al tocar un disco en cualquier sitio, y no
 * otra: había dos diseños para lo mismo y el de aquí se había quedado aparte.
 * El servidor pinta lo que sabe; lo que suena y las canciones llegan después.
 */
export default function RecordView({ record }: { record: PublicRecord }) {
  const router = useRouter();
  const { measured } = useDevice();
  const repo = useRepository();
  const visitor = useIsVisitor();
  // tu biblioteca sale de este dispositivo; el servidor pinta sin ella
  const hydrated = useHydrated();
  const audio = usePlaybackContext();
  const { lib, collections, mine, coverOf } = useCatalogueSave();

  const [full, setFull] = useState<Vinyl | null>(null);
  useEffect(() => {
    let alive = true;
    repo
      .recordBySlug(record.slug)
      .then((v) => alive && v && setFull(v))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [repo, record.slug]);

  /** el tuyo, con tu portada y tu ejemplar, si ya está en tu biblioteca */
  const yours = useMemo(
    () => (visitor || !hydrated ? null : (lib.own.find((v) => v.id === record.slug) ?? null)),
    [visitor, hydrated, lib.own, record.slug],
  );
  const vinyl = useMemo(() => yours ?? full ?? asVinyl(record), [yours, full, record]);

  const actions = useRecordActions(lib, vinyl);

  return (
    <>
      {/* en el teléfono la ficha no se pinta hasta medir (RecordScreen): su forma, mientras */}
      {!measured && (
        <div className="absolute inset-x-0 top-0 z-10 md:hidden">
          <RecordLoadingPhone />
        </div>
      )}
      <RecordSheet
        page
        {...actions}
        vinyl={vinyl}
        // hasta hidratar, lo mismo que pintó el servidor
        canEdit={Boolean(yours)}
        collections={hydrated ? actions.collections : []}
        // con el enlace recién abierto no hay nada detrás
        onClose={() => (previousPath(`/disco/${record.slug}`) ? router.back() : router.push("/explorar"))}
        playing={audio.playing && audio.nowPlaying?.id === vinyl.id}
        onTogglePlay={(v) => (audio.nowPlaying?.id === v.id ? audio.toggleCurrent() : audio.play(v))}
      />
    </>
  );
}
