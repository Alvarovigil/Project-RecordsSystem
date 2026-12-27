"use client";

import { useState } from "react";
import Confirm from "@/components/ui/Confirm";
import Sheet from "@/components/ui/Sheet";
import { useProfileDraft } from "@/components/community/ProfileFields";
import { useSession } from "@/hooks/useSession";
import type { Profile } from "@/lib/data/types";
import SettingsFrame from "./SettingsFrame";

/** Ajustes encima de lo que estés mirando: se abre desde el menú de tu cuenta. */
export default function SettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { profile } = useSession();
  const [saved, setSaved] = useState<Profile | null>(null);
  const shown = saved ?? profile;
  const form = useProfileDraft(shown, open, setSaved);
  /** qué se iba a hacer al salir con algo a medio escribir */
  const [asking, setAsking] = useState(false);
  const close = () => (form.dirty && !form.saving ? setAsking(true) : onClose());

  return (
    <>
      <Sheet open={open} onClose={close} bare label="Ajustes" width={860}>
        <div style={{ height: "min(600px, 78vh, 100vh - 2 * var(--player-h) - 24px)" }}>
          <SettingsFrame profile={shown} form={form} onClose={close} onLeave={onClose} />
        </div>
      </Sheet>
      <Confirm
        open={open && asking}
        onClose={() => setAsking(false)}
        title="Se perderá lo que has cambiado"
        body="Aún no has guardado los cambios de tu perfil."
        confirmLabel="Salir sin guardar"
        cancelLabel="Seguir editando"
        // después de la pregunta, no a la vez: así el foco vuelve por su orden
        onConfirm={() => setTimeout(onClose, 0)}
      />
    </>
  );
}
