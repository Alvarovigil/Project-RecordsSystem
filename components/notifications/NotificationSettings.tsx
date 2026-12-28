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
    <div className={`space-y-6 ${bare ? "" : "px-4 pb-6 pt-5 md:pt-3"}`}>
      {push.state !== "unavailable" && (
        <section>
          <h3 className="label mb-3 text-content-faint">Con Rackr cerrado</h3>
          {push.state === "install" ? (
            <LayerLink
              href="/instalar"
              onNavigate={onNavigate}
              className={`pressable block px-4 py-3.5 transition-colors hover:bg-fill ${BOX}`}
            >
              <span className="block text-body text-content">Instala la app</span>
              <span className="block text-caption text-content-muted">
                En iPhone, las notificaciones y el número del icono solo llegan a la app instalada
              </span>
            </LayerLink>
          ) : push.state === "blocked" ? (
            <p className={`px-4 py-3.5 ${BOX}`}>
              <span className="block text-body text-content">Bloqueadas</span>
              <span className="block text-caption text-content-muted">
                Se vuelven a permitir en los ajustes de este dispositivo
              </span>
            </p>
          ) : (
            <ul className={BOX}>
              <SwitchRow
                label="Avisar en este dispositivo"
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
          <h3 className="label mb-3 text-content-faint">Avísame cuando</h3>
          <ul className={BOX}>
            {KINDS.filter((k) => k.kind !== "shared-wishlist" || features?.wishSharing).map(({ kind, label }) => (
              <SwitchRow
                key={kind}
                label={label}
                on={muted ? !muted.includes(kind) : null}
                onFlip={() => void flip(kind)}
              />
            ))}
          </ul>
          <p className="mt-3 text-caption leading-relaxed text-content-muted">
            Las invitaciones a editar un rack llegan siempre, porque esperan tu respuesta.
          </p>
        </section>
      )}

      {muted === null && push.state === "unavailable" && (
        <p className="text-sub text-content-muted">Los ajustes no están disponibles ahora mismo.</p>
      )}
    </div>
  );
}
