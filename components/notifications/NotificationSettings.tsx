"use client";

import { useEffect, useState } from "react";
import LayerLink from "@/components/ui/LayerLink";
import SwitchRow from "@/components/ui/SwitchRow";
import { useToast } from "@/components/ui/Toast";
import { usePush } from "@/hooks/usePush";
import { useRepository } from "@/hooks/useRepository";
import { useSocial } from "@/hooks/useSocial";
import type { MutableKind } from "@/lib/data/types";

const KINDS: { kind: MutableKind; label: string }[] = [
  { kind: "follow", label: "Alguien empieza a seguirte" },
  { kind: "added-to-list", label: "Añaden discos a un rack que compartís" },
  { kind: "saved-list", label: "Guardan uno de tus racks" },
  { kind: "liked-list", label: "Les gusta uno de tus racks" },
  { kind: "recommendation", label: "Te recomiendan un disco o un rack" },
  { kind: "shared-wishlist", label: "Te mandan una lista de deseos" },
];

const BOX = "overflow-hidden rounded-lg bg-fill-subtle";

/**
 * Qué te avisa, y dónde.
 *
 * Dos preguntas distintas: si este aparato avisa con la app cerrada, y de qué
 * cosas quieres enterarte. Lo apagado no llega a ningún sitio, tampoco a la
 * campana. Es lo mismo desde el panel y desde Ajustes.
 */
export default function NotificationSettings({
  onNavigate,
  bare = false,
}: {
  onNavigate?: () => void;
  /** sin margen propio: ya lo pone quien lo enseña */
  bare?: boolean;
}) {
  const repo = useRepository();
  const toast = useToast();
  const push = usePush();
  const { features } = useSocial();
  /* en el panel, lo mismo sin cajas y del tamaño de los avisos; en Ajustes, como lo demás de allí */
  const dense = !bare;
  const box = dense ? "overflow-hidden rounded-in-well" : BOX;
  const pad = dense ? "px-3 py-2" : "px-4 py-3.5";
  const main = `block text-content ${dense ? "text-sub md:text-caption" : "text-body"}`;
  const head = dense ? "px-3 pb-1 text-caption text-content-faint" : "label mb-3 text-content-faint";
  /** undefined, cargando; null, aquí no se puede elegir */
  const [muted, setMuted] = useState<MutableKind[] | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    repo.mutedNotifications().then(
      (m) => alive && setMuted(m),
      () => alive && setMuted(null),
    );
    return () => {
      alive = false;
    };
  }, [repo]);

  const flip = async (kind: MutableKind) => {
    if (!muted) return;
    const next = muted.includes(kind) ? muted.filter((k) => k !== kind) : [...muted, kind];
    setMuted(next);
    try {
      await repo.setMutedNotifications(next);
    } catch {
      setMuted(muted);
      toast.show("No se ha guardado. Inténtalo otra vez.", { tone: "error" });
    }
  };

  return (
    <div className={dense ? "nest-gap-1.5 space-y-3 px-1.5 pb-3 max-md:px-2 max-md:pt-2" : "space-y-6"}>
      {push.state !== "unavailable" && (
        <section>
          <h3 className={head}>Con Rackr cerrado</h3>
          {push.state === "install" ? (
            <LayerLink
              href="/instalar"
              onNavigate={onNavigate}
              className={`pressable block transition-colors hover:bg-fill ${pad} ${box}`}
            >
              <span className={main}>Instala la app</span>
              <span className="block text-caption text-content-muted">
                En iPhone, las notificaciones y el número del icono solo llegan a la app instalada
              </span>
            </LayerLink>
          ) : push.state === "blocked" ? (
            <p className={`${pad} ${box}`}>
              <span className={main}>Bloqueadas</span>
              <span className="block text-caption text-content-muted">
                Se vuelven a permitir en los ajustes de este dispositivo
              </span>
            </p>
          ) : (
            <ul className={box}>
              <SwitchRow
                label="Avisar en este dispositivo"
                dense={dense}
                note="Con una notificación y un número en el icono"
                on={push.state === "on"}
                busy={push.busy}
                onFlip={() => void (push.state === "on" ? push.turnOff() : push.turnOn())}
              />
            </ul>
          )}
        </section>
      )}

      {muted !== null && (
        <section>
          <h3 className={head}>Avísame cuando</h3>
          <ul className={box}>
            {KINDS.filter((k) => k.kind !== "shared-wishlist" || features?.wishSharing).map(({ kind, label }) => (
              <SwitchRow
                key={kind}
                label={label}
                dense={dense}
                on={muted ? !muted.includes(kind) : null}
                onFlip={() => void flip(kind)}
              />
            ))}
          </ul>
          <p className={`text-caption text-content-muted ${dense ? "px-3 pt-2" : "mt-3 leading-relaxed"}`}>
            Las invitaciones a compartir la colección llegan siempre, porque esperan tu respuesta.
          </p>
        </section>
      )}

      {muted === null && push.state === "unavailable" && (
        <p className={`text-content-muted ${dense ? "px-3 text-caption" : "text-sub"}`}>Los ajustes no están disponibles ahora mismo.</p>
      )}
    </div>
  );
}
