"use client";

import { useEffect, useState } from "react";
import Card from "@/components/ui/Card";
import Avatar from "@/components/ui/Avatar";
import LayerLink from "@/components/ui/LayerLink";
import RackRow from "@/components/community/RackRow";
import { rackOfList } from "@/lib/rack";
import { useRepository } from "@/hooks/useRepository";
import type { FriendWithRecord, ListWithRecord } from "@/lib/data/types";

/**
 * «Quién más lo tiene», en la página pública de un disco.
 *
 * La misma tarjeta que la pantalla de un disco tuyo: la gente que sigues que
 * lo tiene y los racks donde está. Es lo que convierte la ficha de un disco en
 * una puerta a otras colecciones. Si no lo tiene nadie, no aparece.
 */
export default function WhoHasIt({ slug, className = "" }: { slug: string; className?: string }) {
  const repo = useRepository();
  const [friends, setFriends] = useState<FriendWithRecord[]>([]);
  const [racks, setRacks] = useState<ListWithRecord[]>([]);
  const [covers, setCovers] = useState<Record<string, string[]>>({});

  useEffect(() => {
    let alive = true;
    setFriends([]);
    setRacks([]);
    repo
      .friendsWithRelease(slug)
      .then((f) => alive && setFriends(f))
      .catch(() => {});
    repo
      .listsWithRelease(slug)
      .then((ls) => {
        if (!alive) return;
        setRacks(ls);
        if (ls.length)
          repo
            .coversOfLists(ls.map((l) => l.id))
            .then((c) => alive && setCovers(c))
            .catch(() => {});
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [repo, slug]);

  if (friends.length === 0 && racks.length === 0) return null;

  return (
    <div className={className}>
      <Card title="Quién más lo tiene" padded={false}>
        {friends.length > 0 && (
          <ul className="px-2">
            {friends.slice(0, 6).map((f) => (
              <li key={f.user.id}>
                <LayerLink
                  href={`/u/${f.user.username}`}
                  className="pressable flex items-center gap-3 rounded-md px-3 py-2.5 transition-colors hover:bg-fill-subtle"
                >
                  <Avatar name={f.user.displayName} handle={f.user.username} src={f.user.avatarUrl} size="md" />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 break-words text-body text-paper">{f.user.displayName}</span>
                    <span className="line-clamp-2 break-words text-caption text-content-muted">
                      en {f.viaListTitle}
                    </span>
                  </span>
                </LayerLink>
              </li>
            ))}
          </ul>
        )}
        {racks.length > 0 && (
          <>
            {friends.length > 0 && <h3 className="label px-5 pb-1 pt-5 text-content-faint">En estos racks</h3>}
            <ul className="px-2">
              {racks.slice(0, 6).map((l) => (
                <li key={l.id}>
                  <RackRow
                    rack={rackOfList(l, (covers[l.id] ?? [])[0] ?? null)}
                    density="compact"
                    showOwner
                    wrap
                    className="rounded-md px-3"
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}
