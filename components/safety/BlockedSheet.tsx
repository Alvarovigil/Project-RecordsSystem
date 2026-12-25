"use client";

import { useEffect, useState } from "react";
import Sheet from "@/components/ui/Sheet";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import PersonRow from "@/components/community/PersonRow";
import { forgetBlocked, useSocial } from "@/hooks/useSocial";
import type { ShallowProfile } from "@/lib/data/types";

/** Personas bloqueadas, y la manera de dejar de tenerlas bloqueadas. */
export default function BlockedSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { repo } = useSocial();
  const toast = useToast();
  const [people, setPeople] = useState<ShallowProfile[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setFailed(false);
    setPeople(null);
    repo
      .blockedProfiles()
      .then((p) => alive && setPeople(p))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [repo, open, tries]);

  const unblock = async (p: ShallowProfile) => {
    setBusy(p.id);
    try {
      await repo.unblockProfile(p.id);
      forgetBlocked(repo);
      setPeople((prev) => prev?.filter((x) => x.id !== p.id) ?? prev);
      toast.show(`Has desbloqueado a ${p.displayName}`);
    } catch {
      toast.show("No se ha podido desbloquear. Inténtalo otra vez.", { tone: "error" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Personas bloqueadas" size="tall" width={440}>
      <div className="scroll-y min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-3">
        {failed ? (
          <EmptyState
            compact
            title="No hemos podido cargar la lista"
            body="Puede ser la conexión."
            action={{ label: "Reintentar", onClick: () => setTries((n) => n + 1) }}
          />
        ) : people === null ? (
          <SkeletonRows n={3} />
        ) : people.length === 0 ? (
          <EmptyState
            compact
            title="No has bloqueado a nadie"
            body="Puedes hacerlo desde los tres puntos de un perfil, de un rack o de una recomendación."
            action={{ label: "Cerrar", onClick: onClose }}
          />
        ) : (
          <ul>
            {people.map((p) => (
              <li key={p.id} className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <PersonRow profile={p} action={false} />
                </div>
                <Button size="sm" loading={busy === p.id} onClick={() => void unblock(p)}>
                  Desbloquear
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}
