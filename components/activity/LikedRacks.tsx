"use client";

import { useEffect, useState } from "react";
import ListCard from "@/components/community/ListCard";
import EmptyState from "@/components/ui/EmptyState";
import { RackCardShape } from "@/components/ui/Skeleton";
import { useRepository } from "@/hooks/useRepository";
import { known, learn } from "@/lib/data/known";
import type { ListWithRecord } from "@/lib/data/types";

const GRID = "grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3";

type Liked = { racks: ListWithRecord[]; covers: Record<string, string[]>; me: string | null };

/**
 * Los racks a los que has dado like, el último primero.
 *
 * Al quitar uno se queda donde está, con el corazón vacío: volver a pulsarlo
 * es deshacerlo. Se va la próxima vez que se abra la lista.
 */
export default function LikedRacks({ round }: { round: number }) {
  const repo = useRepository();
  const [liked, setLiked] = useState<Liked | null>((known(repo, "/actividad").liked as Liked | undefined) ?? null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    (async () => {
      const [racks, profile] = await Promise.all([repo.likedRacks(), repo.getCurrentProfile()]);
      // sin portadas la lista sigue valiendo
      const covers = racks.length ? await repo.coversOfLists(racks.map((l) => l.id)).catch(() => ({})) : {};
      const all = { racks, covers, me: profile?.id ?? null };
      learn(repo, "/actividad", { liked: all });
      if (alive) setLiked(all);
    })().catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [repo, round, tries]);

  if (failed && !liked)
    return (
      <EmptyState
        title="No hemos podido cargar tus likes"
        body="Comprueba la conexión e inténtalo otra vez."
        action={{ label: "Reintentar", onClick: () => setTries((n) => n + 1) }}
      />
    );

  if (!liked)
    return (
      <div aria-hidden className={GRID}>
        {Array.from({ length: 6 }, (_, i) => (
          <RackCardShape key={i} />
        ))}
      </div>
    );

  if (liked.racks.length === 0)
    return (
      <EmptyState
        art="records"
        title="Todavía no has dado ningún like"
        body="Pulsa el corazón de un rack que te guste y lo tendrás aquí."
        action={{ label: "Explorar racks", href: "/explorar" }}
      />
    );

  return (
    <ul className={`appear ${GRID}`}>
      {liked.racks.map((l) => (
        <li key={l.id} className="min-w-0">
          <ListCard list={l} covers={liked.covers[l.id]} mine={l.ownerId === liked.me} href={`/u/${l.owner.username}/${l.slug}`} />
        </li>
      ))}
    </ul>
  );
}
