"use client";

import { useState } from "react";
import ProfileHero from "@/components/community/ProfileHero";
import RetryImg from "@/components/ui/RetryImg";
import Button from "@/components/ui/Button";
import LayerLink from "@/components/ui/LayerLink";
import ImportSheet from "@/components/import/ImportSheet";
import { useDevice } from "@/hooks/useDevice";
import { useInstall } from "@/hooks/useInstall";
import { useSocial } from "@/hooks/useSocial";
import { ToastIcon, useToast } from "@/components/ui/Toast";
import { openSearch } from "@/lib/search-door";
import { highlightsOf } from "@/lib/collection-portrait";
import { canShareNatively, copy, haptic, publicUrl, share } from "@/lib/platform";
import type { StartItem } from "@/lib/starter/plan";
import type { Vinyl } from "@/lib/types";
import type { Candidate } from "./AboutSteps";
import { shownUrl, type Identity } from "./NameStep";

const nowhere = () => {};

/** Cómo ha quedado: tu página, tal como la ve quien entre. */
export default function PageStep({
  who,
  bio,
  own,
  had,
  following,
  racks,
  picks,
  saving,
  onRetry,
  onLeave,
}: {
  who: Identity;
  bio: string;
  own: StartItem[];
  /** los que ya había en la colección */
  had: Vinyl[];
  following: number;
  racks: number;
  picks: Candidate[];
  saving: { done: number; total: number; stalled: boolean };
  onRetry: () => void;
  /** se va a otro sitio desde aquí: la llegada también ha terminado */
  onLeave: () => void;
}) {
  const toast = useToast();
  const records = [
    ...had,
    ...own.map((i) => ({ title: i.title, artist: i.artist, genre: i.genre }) as Vinyl),
  ];
  const url = publicUrl(`/u/${who.username}`);
  // sin hoja del sistema, «Compartir» solo volvería a copiar: un botón
  const native = canShareNatively();

  const said = () => {
    haptic("success");
    toast.show("Enlace copiado", { media: { icon: ToastIcon.link } });
  };
  const pass = async () => {
    const did = native
      ? await share({ title: who.displayName || `@${who.username}`, text: "Mis discos, en Rackr", url })
      : (await copy(url))
        ? "copied"
        : "failed";
    if (did === "copied") said();
    else if (did === "failed") toast.show("No se ha podido copiar.", { tone: "error" });
  };

  const { features } = useSocial();
  const { ready, standalone } = useInstall();
  const { touch } = useDevice();
  const [importing, setImporting] = useState(false);

  const left = saving.total - saving.done;
  return (
    <>
      <div className="relative overflow-hidden">
        <ProfileHero
          preview
          profile={{ ...who, bio }}
          backdrop={picks[0]?.cover ?? null}
          stats={{ lists: racks, records: records.length, followers: 0, following }}
          racks={racks}
          mine
          taste={{ ...highlightsOf(records), shared: [], onArtist: nowhere, onRecord: nowhere }}
        />
        {picks.length > 0 && (
          <ul className="relative grid grid-cols-3 gap-2.5 px-6 pb-6 pt-4">
            {picks.map((p) => (
              <li key={p.key}>
                <RetryImg src={p.cover} alt={p.title} className="aspect-square w-full rounded-[3px] object-cover shadow-pill" />
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-5 flex items-center gap-3 rounded-lg bg-fill-subtle py-2 pl-4 pr-2">
        <span className="min-w-0 flex-1 select-all truncate text-sub text-content-secondary">{shownUrl(who.username)}</span>
        <Button size="sm" variant="quiet" className="h-9" onClick={() => void pass()}>
          {native ? "Compartir" : "Copiar"}
        </Button>
      </div>

      {(left > 0 || saving.stalled) && (
        <div role="status" className="mt-5 flex items-center gap-3 px-1 text-sub text-content-muted">
          {saving.stalled ? (
            <>
              <span className="min-w-0 flex-1">
                {left === 1 ? "Queda un disco" : `Quedan ${left} discos`} por guardar.
              </span>
              <Button size="sm" variant="secondary" onClick={onRetry}>
                Reintentar
              </Button>
            </>
          ) : (
            <span>
              Guardando tus discos, {saving.done} de {saving.total}. Puedes seguir mientras.
            </span>
          )}
        </div>
      )}

      <h3 className="mb-2.5 mt-8 px-1 text-sub text-content-muted">Para seguir llenándola</h3>
      <ul className="overflow-hidden rounded-lg bg-fill-subtle">
        {touch && (
          <Next
            label="Escanear mis discos"
            note="Con la cámara, por el código de barras"
            href="/coleccion?escanear=1"
            onPress={onLeave}
          />
        )}
        {features?.imports && (
          <Next label="Traer mi colección" note="Si ya la tienes apuntada en otro sitio" onPress={() => setImporting(true)} />
        )}
        {touch && ready && !standalone && (
          <Next label="Instalar la app" note="A pantalla completa y con avisos" href="/instalar" onPress={onLeave} />
        )}
        {!touch && <Next label="Buscar un disco" note="Por título, artista o código" onPress={() => {
          onLeave();
          openSearch({});
        }} />}
      </ul>
      <ImportSheet open={importing} onClose={() => setImporting(false)} />
    </>
  );
}

function Next({ label, note, href, onPress }: { label: string; note: string; href?: string; onPress: () => void }) {
  const cls = "pressable flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-fill";
  const inner = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body text-content">{label}</span>
        <span className="block truncate text-caption text-content-muted">{note}</span>
      </span>
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden className="shrink-0 text-content-faint">
        <path d="M5 2.5 L9.5 7 L5 11.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </>
  );
  return (
    <li className="border-b border-line last:border-b-0">
      {href ? (
        <LayerLink href={href} onNavigate={onPress} className={cls}>
          {inner}
        </LayerLink>
      ) : (
        <button type="button" onClick={onPress} className={cls}>
          {inner}
        </button>
      )}
    </li>
  );
}
