"use client";

import { useState } from "react";
import Sheet from "@/components/ui/Sheet";
import Confirm from "@/components/ui/Confirm";
import { SPLIT_TAIL } from "@/components/ui/SplitButton";
import ReportSheet from "./ReportSheet";
import { useToast, ToastIcon } from "@/components/ui/Toast";
import { resetRepository } from "@/lib/data";
import { useEntryGate } from "@/hooks/useSession";
import { useSocial } from "@/hooks/useSocial";
import type { ReportTarget, ShallowProfile } from "@/lib/data/types";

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
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [reporting, setReporting] = useState(false);

  const unblock = async () => {
    try {
      await repo.unblockProfile(person.id);
      onBlocked?.(false);
      resetRepository();
      toast.show(`Has desbloqueado a ${person.displayName}`, { media: { icon: ToastIcon.person } });
    } catch {
      toast.show("No se ha podido desbloquear. Inténtalo otra vez.", { tone: "error" });
    }
  };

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

  if (!features?.safety) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (!gate()) setOpen(true);
        }}
        aria-label={`Más opciones de ${person.displayName}`}
        aria-haspopup="dialog"
        className={
          look === "tail"
            ? SPLIT_TAIL
            : `pressable hit flex shrink-0 items-center justify-center rounded-full transition-colors ${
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

      <Sheet open={open} onClose={() => setOpen(false)} title={person.displayName} subtitle={`@${person.username}`} size="auto" width={380}>
        <ul className="px-2 py-2">
          <li>
            <Row
              label={`Denunciar ${what}`}
              onClick={() => {
                setOpen(false);
                setReporting(true);
              }}
            />
          </li>
          <li>
            <Row
              danger={!blocked}
              label={blocked ? `Desbloquear a ${person.displayName}` : `Bloquear a ${person.displayName}`}
              onClick={() => {
                setOpen(false);
                if (blocked) void unblock();
                else setAsking(true);
              }}
            />
          </li>
        </ul>
      </Sheet>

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

function Row({ label, danger = false, onClick }: { label: string; danger?: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`pressable flex min-h-[48px] w-full items-center rounded-md px-3 py-3 text-left text-body transition-colors hover:bg-fill ${
        danger ? "text-danger" : "text-paper"
      }`}
    >
      {label}
    </button>
  );
}
