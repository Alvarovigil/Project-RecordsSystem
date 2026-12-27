"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Page } from "@/components/app/AppShell";
import BackButton from "@/components/ui/BackButton";
import Button from "@/components/ui/Button";
import RetryImg from "@/components/ui/RetryImg";
import { SleeveWithDisc } from "@/components/record/Disc";
import CatalogueTracks from "@/components/record/CatalogueTracks";
import RecordSpecsCard from "@/components/RecordSpecsCard";
import RecordThreads from "@/components/record/RecordThreads";
import Card from "@/components/ui/Card";
import CatalogueSheet, { type CatalogueItem } from "@/components/CatalogueSheet";
import RecordSheet from "@/components/mobile/RecordSheet";
import { useToast } from "@/components/ui/Toast";
import ShareSheet from "@/components/ShareSheet";
import { useSocial } from "@/hooks/useSocial";
import { useIsVisitor } from "@/hooks/useSession";
import { useHydrated } from "@/hooks/useHydrated";
import { useDevice } from "@/hooks/useDevice";
import { useCatalogueSave } from "@/hooks/useCatalogueSave";
import { usePlaybackContext } from "@/lib/playback-context";
import { artistHref } from "@/lib/artist";
import { artistText } from "@/lib/record-text";
import { countryLabel } from "@/lib/doors";
import { isWished } from "@/lib/collections";
import { publicUrl, share as shareNative } from "@/lib/platform";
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

/**
 * La página pública de un disco (/disco/<slug>).
 *
 * Se piensa para el móvil, porque es donde se abre un enlace que alguien te
 * ha mandado: la portada grande, el nombre, y una sola acción principal al
 * alcance del pulgar. Esa acción dice lo que pasará en tu caso:
 *
 * - si ya lo tienes, «Abrir en tu colección» (la pantalla del disco de siempre);
 * - si no, «Guardar en Mi Colección», y debajo, más discreto, «Lo quiero»;
 * - sin cuenta, guardar lleva a entrar (el hook se encarga).
 *
 * Debajo, la ficha técnica, que ya existía para la pantalla del disco. Misma
 * cabecera que un rack, un perfil y un artista: lo que la página enseña,
 * difuminado y llevado a negro.
 *
 * En pantalla ancha son dos columnas (`record-page` en globals.css): la portada
 * a la izquierda, quieta, y a la derecha lo que se lee y lo que se hace.
 */
export default function RecordView({ record }: { record: PublicRecord }) {
  const toast = useToast();
  const router = useRouter();
  const visitor = useIsVisitor();
  // tu biblioteca sale de este dispositivo; el servidor pinta sin ella
  const hydrated = useHydrated();
  const { isPhone, measured } = useDevice();
  const playback = usePlaybackContext();
  const { lib, collections, mine, save, wish, saving, saved, coverOf } = useCatalogueSave();

  const [looking, setLooking] = useState<CatalogueItem | null>(null);
  const [open, setOpen] = useState<Vinyl | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  /* Con sitio de sobra la ficha técnica se abre sola: al lado de la portada,
     una fila plegada y nada debajo era media pantalla en negro. */
  const [specs, setSpecs] = useState(false);
  useEffect(() => {
    if (measured && !isPhone) setSpecs(true);
  }, [measured, isPhone]);

  /** el disco, si ya está en tu biblioteca (con cuenta) */
  const yours = useMemo(
    () => (visitor || !hydrated ? null : lib.releases.find((v) => v.id === record.slug) ?? null),
    [visitor, hydrated, lib.releases, record.slug],
  );
  /* el nombre sale de este dispositivo: el servidor no lo sabe, y decir otro en
     el primer render rompía el relevo de React */
  const mineName = (hydrated && mine?.name) || "Mi Colección";
  const wished = Boolean(yours && isWished(collections, yours.id));
  const owned = Boolean(yours) && !wished;

  /** el mismo objeto que la hoja del catálogo sabe guardar */
  const item: CatalogueItem | null = record.discogsId
    ? {
        id: record.discogsId,
        title: `${record.artist} - ${record.title}`,
        year: record.year ?? undefined,
        label: record.label ?? undefined,
        genre: record.genre ?? undefined,
        country: record.country ?? undefined,
        cover_image: record.cover ?? undefined,
      }
    : null;

  const { features } = useSocial();
  const [sharing, setSharing] = useState(false);
  const onShare = async () => {
    // con cuenta, la hoja: ahí está también mandárselo a alguien de Rackr
    if (features?.recommendations) return setSharing(true);
    const result = await shareNative({
      title: `${record.title} — ${record.artist}`,
      url: publicUrl(`/disco/${record.slug}`),
    });
    if (result === "copied") toast.show("Enlace copiado");
  };

  const saveNow = async () => {
    if (!item) return;
    const v = await save(item);
    if (v) {
      setJustSaved(true);
      setOpen(v);
    }
  };

  const meta = [record.year, record.label, countryLabel(record.country)].filter(Boolean).join(" · ");

  return (
    <Page width="content">
      <ShareSheet
        open={sharing}
        onClose={() => setSharing(false)}
        image={`/api/share/record?slug=${encodeURIComponent(record.slug)}`}
        link={publicUrl(`/disco/${record.slug}`)}
        title={`${record.title} — ${record.artist}`}
        filename={`${record.slug}.png`}
        thing={{
          subject: { releaseId: record.slug },
          title: record.title,
          subtitle: record.artist,
          cover: record.cover,
        }}
      />
      <div className="record-page">
      <header
        className="record-page-head bleed-screen relative mb-6 pb-2 text-center"
        style={{ marginTop: "calc(-1 * max(1.5rem, var(--safe-top)))" }}
      >
        {/* el fondo: la portada, difuminada y llevada a negro */}
        <div aria-hidden className="record-page-ground ground-edge absolute inset-0 overflow-hidden">
          {record.cover ? (
            <RetryImg src={record.cover} alt="" className="h-full w-full scale-125 object-cover blur-2xl" />
          ) : (
            <div className="h-full w-full bg-fill-subtle" />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-ink/45 via-ink/60 to-surface" />
        </div>

        <div
          className="record-page-bar relative z-10 flex items-center justify-between px-gutter"
          style={{ paddingTop: "calc(max(1.5rem, var(--safe-top)) + 0.25rem)" }}
        >
          <BackButton />
          <button
            type="button"
            onClick={() => void onShare()}
            aria-label={`Compartir ${record.title}`}
            className="pressable hit flex h-10 w-10 items-center justify-center rounded-full bg-ink/38 text-paper ring-1 ring-inset ring-paper/[0.08] backdrop-blur-xl transition-colors hover:bg-ink/60"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M8 10.5V2.6 M5 5.4 L8 2.4 L11 5.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M3.2 9.4v3.2a1 1 0 0 0 1 1h7.6a1 1 0 0 0 1-1V9.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="record-page-cover relative z-10 mx-auto mt-4 w-[70%] max-w-[300px]">
          {record.cover ? (
            <SleeveWithDisc
              discogsId={record.discogsId}
              cover={record.cover}
              title={record.title}
              artist={record.artist}
            >
              <RetryImg
                src={record.cover}
                alt={`Portada de ${record.title}`}
                className="aspect-square w-full rounded-[3px] object-cover shadow-[0_24px_60px_rgba(0,0,0,0.55)]"
              />
            </SleeveWithDisc>
          ) : (
            <div className="aspect-square w-full rounded-[3px] bg-fill" />
          )}
        </div>

        <div className="relative z-10 mx-auto mt-6 max-w-[34rem] px-gutter lg:mx-0 lg:mt-0 lg:px-0 lg:text-left">
          <h1 className="text-title font-medium text-paper lg:text-display">{record.title}</h1>
          {artistHref(record.artist) ? (
            <Link
              href={artistHref(record.artist)!}
              className="pressable mt-1 inline-block text-body text-content-secondary transition-colors hover:text-paper"
            >
              {record.artist}
            </Link>
          ) : (
            <p className="mt-1 text-body text-content-secondary">{artistText(record.artist)}</p>
          )}
          {meta && <p className="mt-1.5 text-sub text-content-muted">{meta}</p>}
        </div>
      </header>

      {/* Una acción principal, a todo el ancho en el móvil: donde va el pulgar. */}
      <div className="mx-auto flex w-full max-w-[22rem] flex-col items-stretch gap-2.5 lg:mx-0 lg:mt-7">
        {owned && yours ? (
          <>
            <Button variant="primary" size="lg" block onClick={() => setOpen(yours)}>
              Abrir en tu colección
            </Button>
            <p className="text-center text-sub lg:text-left text-content-muted">Ya está en {mineName}.</p>
          </>
        ) : item ? (
          <>
            <Button
              variant="primary"
              size="lg"
              block
              loading={saving === item.id}
              disabled={Boolean(saved[item.id])}
              onClick={() => void saveNow()}
            >
              {saved[item.id] ? "Guardado" : `Guardar en ${mineName}`}
            </Button>
            {wished ? (
              <p className="text-center text-sub lg:text-left text-content-muted">Lo tienes en deseos.</p>
            ) : (
              <Button variant="ghost" size="lg" block onClick={() => setLooking(item)}>
                Lo quiero, o en otro rack
              </Button>
            )}
          </>
        ) : null}
      </div>

      {/* antes que la ficha técnica: de aquí se va a otras personas y a otros discos */}
      <div className="mx-auto mt-10 w-full max-w-[34rem] lg:mx-0">
        <Card>
          <RecordThreads source={record} onOpen={(v) => router.push(`/disco/${v.id}`)} />
        </Card>
      </div>

      {record.discogsId && (
        <section className="mx-auto mt-2.5 w-full max-w-[34rem] lg:mx-0">
          {item && <CatalogueTracks item={item} artist={record.artist} title={record.title} />}
          <RecordSpecsCard discogsId={record.discogsId} open={specs} onOpenChange={setSpecs} />
        </section>
      )}

      </div>

      <CatalogueSheet
        item={looking}
        onClose={() => setLooking(null)}
        targetName={mineName}
        saved={Boolean(looking && saved[looking.id])}
        busy={saving === looking?.id}
        onSave={() => (looking ? save(looking) : null)}
        onSaved={(v) => {
          setLooking(null);
          setJustSaved(true);
          setOpen(v);
        }}
        onWish={() => looking && void wish(looking).then((ok) => ok && setLooking(null))}
        collections={collections}
        coverOf={coverOf}
        onAddToList={(listId, v) => void lib.saveToList(v, listId)}
        onRemoveFromList={(listId, v) => void lib.removeFromList(listId, v.id)}
      />

      <RecordSheet
        vinyl={open}
        onClose={() => {
          setOpen(null);
          setJustSaved(false);
        }}
        pickOnOpen={justSaved}
        collections={collections}
        activeListId={mine?.id ?? ""}
        playing={Boolean(open && playback.nowPlaying?.id === open.id && playback.playing)}
        onTogglePlay={() => open && playback.toggle(open)}
        onAddTo={(listId, v) => lib.saveToList(v, listId)}
        onRemoveFromActive={(v) => void lib.removeFromList(mine?.id ?? "", v.id)}
        onRemoveFromList={(listId, v) => void lib.removeFromList(listId, v.id)}
        coverOf={coverOf}
        onDelete={(v) => void lib.deleteRelease(v.id)}
      />
    </Page>
  );
}
