"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import RecordSheet from "@/components/mobile/RecordSheet";
import RecordLoading, { RecordLoadingPhone } from "@/components/record/RecordLoading";
import { useDevice } from "@/hooks/useDevice";
import { useRecordActions } from "@/hooks/useRecordActions";
import { useCatalogueSave } from "@/hooks/useCatalogueSave";
import { useHydrated } from "@/hooks/useHydrated";
import { useRepository } from "@/hooks/useRepository";
import { useWarm } from "@/hooks/useWarm";
import { known, learn, readOnce } from "@/lib/data/known";
import { useIsVisitor } from "@/hooks/useSession";
import { usePlaybackContext } from "@/lib/playback-context";
import { previousPath } from "@/lib/nav-history";
import type { PublicRecord } from "@/lib/public-record";
import type { Vinyl } from "@/lib/types";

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
export default function RecordView({ record, early = false }: { record: PublicRecord; /** es el esqueleto de la ruta */ early?: boolean }) {
  const router = useRouter();
  const { measured } = useDevice();
  const repo = useRepository();
  const visitor = useIsVisitor();
  // tu biblioteca sale de este dispositivo; el servidor pinta sin ella
  const hydrated = useHydrated();
  const audio = usePlaybackContext();
  const { lib, collections, mine, coverOf } = useCatalogueSave();

  const path = `/disco/${record.slug}`;
  const before = useWarm(() => known(repo, path).items?.[0] ?? null, null);
  const [full, setFull] = useState<Vinyl | null>(before);
  useEffect(() => {
    let alive = true;
    readOnce(repo, path, early, () => repo.recordBySlug(record.slug))
      .then((v) => {
        if (!v) return;
        learn(repo, path, { record, items: [v] });
        if (alive) setFull(v);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [repo, path, record, early]);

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

/** La pantalla del disco con lo que sabía la tarjeta pulsada; sin nada, su forma. */
export function LoadingRecord() {
  const repo = useRepository();
  const { slug } = useParams<{ slug: string }>();
  const record = useWarm(() => known(repo, `/disco/${slug}`).record ?? null, null);
  return record ? <RecordView record={record} early /> : <RecordLoading />;
}
