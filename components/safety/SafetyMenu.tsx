"use client";

import { useRef, useState } from "react";
import Popover from "@/components/ui/Popover";
import Sheet, { SheetRow } from "@/components/ui/Sheet";
import { useDevice } from "@/hooks/useDevice";
import Confirm from "@/components/ui/Confirm";
import { SPLIT_TAIL } from "@/components/ui/SplitButton";
import ReportSheet from "./ReportSheet";
import { useToast, ToastIcon } from "@/components/ui/Toast";
import { resetRepository } from "@/lib/data";
import { useEntryGate, useIsVisitor } from "@/hooks/useSession";
import { useSocial } from "@/hooks/useSocial";
import { isOfficial } from "@/lib/official";
import type { ReportTarget, ShallowProfile } from "@/lib/data/types";

/** Desbloquear, desde estos tres puntos o desde el botón de una cabecera. */
export function useUnblock(person: Pick<ShallowProfile, "id" | "displayName">, onBlocked?: (blocked: boolean) => void) {
  const { repo } = useSocial();
  const toast = useToast();
  return async () => {
    try {
      await repo.unblockProfile(person.id);
      onBlocked?.(false);
      resetRepository();
      toast.show(`Has desbloqueado a ${person.displayName}`, { media: { icon: ToastIcon.person } });
    } catch {
      toast.show("No se ha podido desbloquear. Inténtalo otra vez.", { tone: "error" });
    }
  };
}

/**
 * Los tres puntos de lo que ha hecho otra persona: denunciar y bloquear.
 *
 * El mismo menú en un perfil, en un rack y en una recomendación, porque es la
 * misma decisión. Bloquear se pregunta antes y dice la verdad de lo que hace:
 * lo público se sigue pudiendo ver sin cuenta, y prometer otra cosa sería
 * peor que no ofrecerlo.
 */
export default function SafetyMenu({
  target,
  id,
  person,
  blocked = false,
  onBlocked,
  look = "plain",
}: {
  target: ReportTarget;
  /** el id de lo que se denuncia */
  id: string;
  person: ShallowProfile;
  blocked?: boolean;
  /** después de bloquear o desbloquear, para que la pantalla se ponga al día */
  onBlocked?: (blocked: boolean) => void;
  /** `glass`: como BackButton, sobre una imagen. `button`: como los redondos de un rack; `tail`: el remate de una pastilla */
  look?: "plain" | "glass" | "button" | "tail";
}) {
  const { repo, features } = useSocial();
  const toast = useToast();
  const gate = useEntryGate();
  const visitor = useIsVisitor();
  const { isPhone } = useDevice();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [reporting, setReporting] = useState(false);

  const unblock = useUnblock(person, onBlocked);

  const block = async () => {
    try {
      await repo.blockProfile(person.id);
      onBlocked?.(true);
      // bloquear corta seguimientos, guardados y racks compartidos: todo se relee
      resetRepository();
      // sin «Deshacer»: desbloquear no devuelve lo que el bloqueo ha cortado
      toast.show(`Has bloqueado a ${person.displayName}`, { media: { icon: ToastIcon.person } });
    } catch {
      toast.show("No se ha podido bloquear. Inténtalo otra vez.", { tone: "error" });
    }
  };

  const what =
    target === "profile" ? "este perfil" : target === "list" ? "este rack" : "esta recomendación";

  // a la cuenta de la casa ni se la bloquea ni se la denuncia
  if (!features?.safety || isOfficial(person.id)) return null;

  const rows = (
    <>
      <SheetRow
        label={`Denunciar ${what}`}
        onClick={() => {
          setOpen(false);
          setReporting(true);
        }}
      />
      <SheetRow
        danger={!blocked}
        label={blocked ? `Desbloquear a ${person.displayName}` : `Bloquear a ${person.displayName}`}
        onClick={() => {
          setOpen(false);
          if (blocked) void unblock();
          else setAsking(true);
        }}
      />
    </>
  );

  return (
    <>
      <button
        type="button"
        ref={button}
        onClick={() => {
          if (open || !gate("denunciar o bloquear")) setOpen(!open);
        }}
        disabled={visitor}
        aria-expanded={open}
        aria-label={`Más opciones de ${person.displayName}`}
        aria-haspopup
        className={
          look === "tail"
            ? SPLIT_TAIL
            : `pressable hit flex shrink-0 items-center justify-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
                look === "glass"
                  ? "h-10 w-10 bg-ink/38 text-paper ring-1 ring-inset ring-paper/[0.08] backdrop-blur-xl hover:bg-ink/60"
                  : look === "button"
                    ? "h-12 w-12 bg-fill text-paper hover:bg-fill-strong"
                    : "h-8 w-8 text-content-muted hover:text-paper"
              }`
        }
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
          <circle cx="3" cy="8" r="1.35" />
          <circle cx="8" cy="8" r="1.35" />
          <circle cx="13" cy="8" r="1.35" />
        </svg>
      </button>

      {/* en el teléfono, la hoja; con ratón, junto a los tres puntos */}
      {isPhone ? (
        <Sheet open={open} onClose={() => setOpen(false)} title={person.displayName} subtitle={`@${person.username}`} size="auto">
          <div className="py-2">{rows}</div>
        </Sheet>
      ) : (
        <Popover
          open={open}
          onClose={() => setOpen(false)}
          anchor={button}
          label={`Más opciones de ${person.displayName}`}
          place="end"
          className="w-60 py-1.5"
        >
          {rows}
        </Popover>
      )}

      <Confirm
        open={asking}
        onClose={() => setAsking(false)}
        title={`¿Bloquear a ${person.displayName}?`}
        body="Dejaréis de seguiros y de compartir racks. Desbloquear no lo recupera. No le avisaremos. Lo que tengas público se puede seguir viendo sin cuenta."
        confirmLabel="Bloquear"
        onConfirm={() => void block()}
      />

      <ReportSheet
        open={reporting}
        onClose={() => setReporting(false)}
        what={what}
        onSend={(reason, details) => repo.report(target, id, reason, details)}
      />
    </>
  );
}
