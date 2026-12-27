"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import LayerLink from "@/components/ui/LayerLink";
import ImportSheet from "@/components/import/ImportSheet";
import { useDevice } from "@/hooks/useDevice";
import { useInstall } from "@/hooks/useInstall";
import { useSocial } from "@/hooks/useSocial";
import { ToastIcon, useToast } from "@/components/ui/Toast";
import { openSearch } from "@/lib/search-door";
import { canShareNatively, copy, haptic, publicUrl, share } from "@/lib/platform";
import type { Candidate } from "./AboutSteps";
import Fan, { BLANKS } from "./Fan";
import { shownUrl, type Identity } from "./NameStep";

/** como un botón `ghost`, pero cierra la llegada antes de cambiar de pantalla */
const LINK =
  "pressable inline-flex h-11 items-center rounded-full px-2.5 text-sub font-medium text-content-secondary transition-colors hover:bg-fill-subtle hover:text-paper";

/** Cómo ha quedado: tu página, tal como la ve quien entre. */
export default function PageStep({
  who,
  bio,
  owned,
  wished,
  following,
  picks,
  saving,
  onRetry,
  onLeave,
}: {
  who: Identity;
  bio: string;
  owned: number;
  wished: number;
  following: number;
  picks: Candidate[];
  saving: { done: number; total: number; stalled: boolean };
  onRetry: () => void;
  /** se va a otro sitio desde aquí: la llegada también ha terminado */
  onLeave: () => void;
}) {
  const toast = useToast();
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
  const [first, second, third] = picks;
  // el primero manda: en el centro, con los otros a los lados
  const shown = third ? [second, first, third] : picks;
  const counts = [
    owned && `${owned} ${owned === 1 ? "disco" : "discos"}`,
    wished && `${wished} ${wished === 1 ? "deseo" : "deseos"}`,
    following && `${following} siguiendo`,
  ].filter(Boolean);
  return (
    <>
      <Fan
        items={shown.length ? shown.map((p) => ({ key: p.key, src: p.cover })) : BLANKS}
        size="min(40vw, 22dvh, 200px)"
      />
      <p className="mt-12 max-w-full truncate text-title font-medium text-paper">{who.displayName || `@${who.username}`}</p>
      {bio && <p className="mt-2 max-w-[32ch] text-balance text-body text-content-secondary">{bio}</p>}
      {counts.length > 0 && <p className="mt-2 text-sub text-content-muted">{counts.join(" · ")}</p>}

      <button
        type="button"
        onClick={() => void pass()}
        className="pressable mt-7 inline-flex h-11 max-w-full items-center gap-3 rounded-full bg-fill px-5 text-sub transition-colors hover:bg-fill-strong"
      >
        <span className="truncate text-content-secondary">{shownUrl(who.username)}</span>
        <span className="shrink-0 font-medium text-paper">{native ? "Compartir" : "Copiar"}</span>
      </button>

      {(left > 0 || saving.stalled) && (
        <div role="status" className="mt-5 flex flex-col items-center gap-3 text-caption text-content-muted">
          {saving.stalled ? (
            <>
              <span>{left === 1 ? "Queda un disco" : `Quedan ${left} discos`} por guardar.</span>
              <Button size="sm" onClick={onRetry}>
                Reintentar
              </Button>
            </>
          ) : (
            <span>
              Guardando, {saving.done} de {saving.total}
            </span>
          )}
        </div>
      )}

      <div className="mt-8 flex flex-wrap justify-center gap-x-1">
        {touch ? (
          <LayerLink href="/coleccion?escanear=1" onNavigate={onLeave} className={LINK}>
            Escanear más
          </LayerLink>
        ) : (
          <Button
            variant="ghost"
            className={`${LINK} !px-2.5 !text-sub`}
            onClick={() => {
              onLeave();
              openSearch({});
            }}
          >
            Buscar más discos
          </Button>
        )}
        {features?.imports && (
          <Button variant="ghost" className={`${LINK} !px-2.5 !text-sub`} onClick={() => setImporting(true)}>
            Importar colección
          </Button>
        )}
        {touch && ready && !standalone && (
          <LayerLink href="/instalar" onNavigate={onLeave} className={LINK}>
            Instalar app
          </LayerLink>
        )}
      </div>
      <ImportSheet open={importing} onClose={() => setImporting(false)} />
    </>
  );
}
