"use client";

import { useEffect, useState } from "react";
import Sheet from "@/components/ui/Sheet";
import Button from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import type { Outcome, ReportReason } from "@/lib/data/types";

const REASONS: { value: ReportReason; label: string }[] = [
  { value: "spam", label: "Es publicidad o spam" },
  { value: "abuse", label: "Acoso, insultos u odio" },
  { value: "sexual", label: "Contenido sexual" },
  { value: "impersonation", label: "Se hace pasar por otra persona" },
  { value: "other", label: "Otra cosa" },
];

const MAX = 500;

/** Denunciar: un motivo, y si se quiere, contarlo. */
export default function ReportSheet({
  open,
  onClose,
  what,
  onSend,
}: {
  open: boolean;
  onClose: () => void;
  /** «este perfil», «este rack», «esta recomendación» */
  what: string;
  onSend: (reason: ReportReason, details: string) => Promise<Outcome>;
}) {
  const toast = useToast();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) setError(null);
  }, [open]);

  const submit = async () => {
    if (!reason || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await onSend(reason, details.trim());
      if (!r.ok) return setError(r.error);
      setReason(null);
      setDetails("");
      onClose();
      // la segunda no se guarda: decir «enviada» sería mentir
      toast.show(
        r.already
          ? `Ya habías denunciado ${what}. Vale la primera denuncia.`
          : "Denuncia enviada. Gracias por avisar.",
      );
    } catch {
      setError("No se ha enviado. Lo que has escrito sigue aquí: inténtalo otra vez.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={`Denunciar ${what}`} subtitle="No le diremos que has sido tú" size="tall" width={420}>
      <div className="scroll-y flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div role="radiogroup" aria-label="Motivo" className="px-5 pb-2">
          {REASONS.map((r) => (
            <label
              key={r.value}
              className="pressable flex min-h-[48px] cursor-pointer items-center gap-3 border-b border-line py-3 text-body text-paper last:border-b-0"
            >
              <span className="min-w-0 flex-1">{r.label}</span>
              <input
                type="radio"
                name="report-reason"
                checked={reason === r.value}
                onChange={() => setReason(r.value)}
                className="h-5 w-5 shrink-0 appearance-none rounded-full border border-line-strong transition-colors checked:border-[6px] checked:border-paper"
              />
            </label>
          ))}
        </div>
        <div className="px-5 pb-5 pt-2">
          <label htmlFor="report-details" className="label text-content-muted">
            Cuéntanos más (opcional)
          </label>
          <textarea
            id="report-details"
            value={details}
            maxLength={MAX}
            rows={3}
            onChange={(e) => setDetails(e.target.value)}
            className="mt-2 w-full resize-none rounded-control border border-line-strong bg-transparent px-3 py-2.5 text-body text-paper outline-none focus:border-line-focus"
          />
        </div>
        <div className="sticky bottom-0 mt-auto border-t border-line bg-surface-raised/95 px-5 pb-3 pt-3 backdrop-blur-md">
          {error && (
            <p role="alert" className="pb-3 text-sub text-danger">
              {error}
            </p>
          )}
          <Button variant="primary" size="lg" block loading={busy} disabled={!reason} onClick={() => void submit()}>
            {reason ? "Enviar denuncia" : "Elige un motivo"}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
