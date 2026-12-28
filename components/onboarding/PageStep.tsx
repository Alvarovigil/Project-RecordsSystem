"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import ImportSheet from "@/components/import/ImportSheet";
import { useSocial } from "@/hooks/useSocial";
import { ToastIcon, useToast } from "@/components/ui/Toast";
import { canShareNatively, copy, haptic, publicUrl, share } from "@/lib/platform";
import { GLASS } from "./Entry";
import { shownUrl, type Identity } from "./NameStep";

/** Cómo ha quedado: tu página, tal como la ve quien entre. */
export default function PageStep({
  who,
  owned,
  wished,
  following,
  saving,
  onRetry,
}: {
  who: Identity;
  owned: number;
  wished: number;
  following: number;
  saving: { done: number; total: number; stalled: boolean };
  onRetry: () => void;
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
  const [importing, setImporting] = useState(false);

  const left = saving.total - saving.done;
  const counts = [
    owned && `${owned} ${owned === 1 ? "disco" : "discos"}`,
    wished && `${wished} ${wished === 1 ? "deseo" : "deseos"}`,
    following && `${following} siguiendo`,
  ].filter(Boolean);
  return (
    <>
      <p className="max-w-full truncate text-title font-medium text-paper">{who.displayName || `@${who.username}`}</p>
      {counts.length > 0 && <p className="mt-2 text-sub text-content-muted">{counts.join(" · ")}</p>}

      <button
        type="button"
        onClick={() => void pass()}
        className={`pressable mt-7 inline-flex h-10 max-w-full items-center gap-3 rounded-full px-4 text-sub transition-colors hover:bg-paper/[0.12] ${GLASS}`}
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

      {features?.imports && (
        <Button variant="ghost" className="mt-6" onClick={() => setImporting(true)}>
          Importar una colección
        </Button>
      )}
      <ImportSheet open={importing} onClose={() => setImporting(false)} />
    </>
  );
}
