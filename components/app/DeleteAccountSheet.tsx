"use client";

import { useState } from "react";
import Sheet from "@/components/ui/Sheet";
import Button from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { haptic } from "@/lib/platform";

/**
 * Borrar la cuenta: lo único de la app que no tiene «Deshacer».
 *
 * Por eso no es un «¿Seguro?» que se acepta sin leer: dice qué se pierde, y
 * pide escribir tu @ para que el botón se encienda. Cuesta tres segundos a
 * quien lo quiere de verdad y es imposible hacerlo sin querer.
 */
export default function DeleteAccountSheet({
  open,
  onClose,
  handle,
  onDeleted,
}: {
  open: boolean;
  onClose: () => void;
  handle: string;
  onDeleted: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Borrar la cuenta" size="auto" width={420}>
      {open && <Body handle={handle} onDeleted={onDeleted} />}
    </Sheet>
  );
}

function Body({ handle, onDeleted }: { handle: string; onDeleted: () => void }) {
  const toast = useToast();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const ok = typed.trim().replace(/^@/, "").toLowerCase() === handle.toLowerCase();

  const remove = async () => {
    if (!ok || busy) return;
    setBusy(true);
    try {
      const sb = getSupabaseBrowserClient();
      const token = (await sb?.auth.getSession())?.data.session?.access_token;
      if (!token) throw new Error("Tu sesión ha caducado. Entra otra vez y vuelve a intentarlo.");
      const res = await fetch("/api/account", { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? "No se ha podido borrar. Inténtalo otra vez.");
      haptic("success");
      onDeleted();
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "No se ha podido borrar.", { tone: "error" });
      setBusy(false);
    }
  };

  return (
    <div className="px-5 pb-5 pt-3">
      <p className="text-body leading-relaxed text-content-secondary">Se borra para siempre, y no se puede recuperar:</p>
      <ul className="mt-3 space-y-1.5 text-sub leading-relaxed text-content-secondary">
        <li>· tu perfil y tu página pública,</li>
        <li>· tu colección, tus deseos y tus racks,</li>
        <li>· lo que apuntaste de cada copia, y a quién sigues.</li>
      </ul>
      <p className="mt-4 text-sub leading-relaxed text-content-muted">
        Si quieres quedarte con tus discos, exporta antes tu colección desde Ajustes.
      </p>

      <label className="mt-6 block text-sub text-content-secondary" htmlFor="delete-handle">
        Escribe @{handle} para confirmar
      </label>
      <input
        id="delete-handle"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder={`@${handle}`}
        className="mt-2 h-11 w-full rounded-control border border-line-strong bg-transparent px-3 text-body text-paper outline-none transition-colors placeholder:text-content-faint focus:border-line-focus"
      />

      <Button variant="danger" block className="mt-5" disabled={!ok} loading={busy} onClick={remove}>
        Borrar mi cuenta para siempre
      </Button>
    </div>
  );
}
