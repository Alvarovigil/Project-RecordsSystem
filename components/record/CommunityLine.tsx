"use client";

import Avatar from "@/components/ui/Avatar";
import { useRecordThreads } from "@/hooks/useRecordThreads";
import type { ThreadSource } from "@/lib/threads";

/**
 * Quién más lo tiene, en una línea bajo el título de la estantería.
 *
 * Tres caras y una frase: abre la ficha del disco por la comunidad. Sin nada
 * que contar no sale: «en 0 racks» no es un dato.
 */
export default function CommunityLine({ source, onOpen }: { source: ThreadSource; onOpen: () => void }) {
  const { threads } = useRecordThreads(source);
  const people = threads?.people.filter((p) => !p.wants) ?? [];
  const racks = threads?.racks.length ?? 0;
  if (!people.length) return null;
  return (
    <button
      onClick={onOpen}
      className="appear pressable hit group pointer-events-auto mt-2.5 flex items-center gap-2 text-sub text-content-secondary transition-colors hover:text-paper"
    >
      <span className="flex -space-x-1.5">
        {people.slice(0, 3).map((p) => (
          <span key={p.user.id} className="rounded-full ring-2 ring-ink">
            <Avatar name={p.user.displayName} handle={p.user.username} src={p.user.avatarUrl} size="xs" />
          </span>
        ))}
      </span>
      <span>
        {people.length === 1 ? "Lo tiene 1 persona" : `Lo tienen ${people.length} personas`}
        {racks > 1 && ` en ${racks} racks`}
      </span>
      <span aria-hidden className="text-content-faint transition-transform group-hover:translate-x-0.5">
        →
      </span>
    </button>
  );
}
