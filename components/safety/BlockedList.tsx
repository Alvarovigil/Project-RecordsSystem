"use client";

import { useEffect, useState } from "react";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import PersonRow from "@/components/community/PersonRow";
import { forgetBlocked, useSocial } from "@/hooks/useSocial";
import type { ShallowProfile } from "@/lib/data/types";

/** Personas bloqueadas, y la manera de dejar de tenerlas bloqueadas. */
export default function BlockedList({ onNavigate }: { onNavigate?: () => void }) {
  const { repo } = useSocial();
  const toast = useToast();
  const [people, setPeople] = useState<ShallowProfile[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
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
  }, [repo, tries]);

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

  if (failed)
    return (
      <EmptyState
        compact
        title="No hemos podido cargar la lista"
        body="Comprueba la conexión e inténtalo otra vez."
        action={{ label: "Reintentar", onClick: () => setTries((n) => n + 1) }}
      />
    );
  if (people === null) return <SkeletonRows n={1} />;
  if (people.length === 0)
    return (
      <p className="text-sub text-content-muted">
        No has bloqueado a nadie. Se hace desde los tres puntos de un perfil, de un rack o de una recomendación.
      </p>
    );
  return (
    <ul>
      {people.map((p) => (
        <li key={p.id} className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <PersonRow profile={p} action={false} onNavigate={onNavigate} />
          </div>
          <Button size="sm" loading={busy === p.id} onClick={() => void unblock(p)}>
            Desbloquear
          </Button>
        </li>
      ))}
    </ul>
  );
}
