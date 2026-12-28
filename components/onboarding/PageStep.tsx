"use client";

import Button from "@/components/ui/Button";
import { ToastIcon, useToast } from "@/components/ui/Toast";
import { canShareNatively, copy, haptic, publicUrl, share } from "@/lib/platform";
import { COLUMN, FIELD } from "./Entry";
import { shownUrl, type Identity } from "./NameStep";

/** Cómo ha quedado: tu página, tal como la ve quien entre. */
export default function PageStep({
  who,
  saving,
  onRetry,
}: {
  who: Identity;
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

  const left = saving.total - saving.done;
  return (
    <>
      <button
        type="button"
        onClick={() => void pass()}
        className={`pressable flex h-[52px] items-center justify-between gap-3 rounded-[16px] px-4 text-body transition-shadow hover:ring-paper/40 ${COLUMN} ${FIELD}`}
      >
        <span className="truncate text-content-secondary">{shownUrl(who.username)}</span>
        <span className="shrink-0 font-medium text-paper">{native ? "Compartir" : "Copiar"}</span>
      </button>

      {(left > 0 || saving.stalled) && (
        <div role="status" className="mt-3 flex flex-col items-center gap-3 text-caption text-content-muted">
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

    </>
  );
}
