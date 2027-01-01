"use client";

import { useCallback, useEffect, useState } from "react";
import { useRepository } from "./useRepository";
import { useWarm } from "./useWarm";
import { knownProfile } from "./useSession";
import type { LibraryRepository, Relationship } from "@/lib/data/types";

const NOBODY: Relationship = { following: false, followsYou: false, isYou: false };
const YOU: Relationship = { ...NOBODY, isYou: true };

const seen = new WeakMap<LibraryRepository, Map<string, Relationship>>();
const recall = (repo: LibraryRepository, id: string | undefined) =>
  id ? (seen.get(repo)?.get(id) ?? (knownProfile()?.id === id ? YOU : null)) : null;
function remember(repo: LibraryRepository, id: string, rel: Relationship) {
  const all = seen.get(repo) ?? new Map<string, Relationship>();
  seen.set(repo, all.set(id, rel));
}

/**
 * Following someone, with the two things every implementation gets wrong.
 *
 * One: it is optimistic. A follow that waits for a round trip before changing
 * the button makes people press it twice, and the second press unfollows.
 * The state flips first and rolls back only if the write actually failed.
 *
 * Two: it knows whether they follow you. That single fact turns a stranger's
 * profile into a decision, and it has to arrive with the button rather than
 * after it — otherwise the row visibly rearranges under the thumb aiming at it.
 */
export function useRelationship(profileId: string | undefined) {
  const repo = useRepository();
  /* lo último que se supo: el botón no desaparece al volver a una pantalla */
  const known = useWarm(() => recall(repo, profileId), null);
  const [own, setOwn] = useState<{ of: string; rel: Relationship } | null>(null);
  const rel = own && own.of === profileId ? own.rel : known;
  const setRel = useCallback(
    (next: Relationship) => {
      if (!profileId) return;
      remember(repo, profileId, next);
      setOwn({ of: profileId, rel: next });
    },
    [repo, profileId],
  );

  const load = useCallback(() => {
    if (!profileId) return;
    repo
      .relationship(profileId)
      .then(setRel)
      .catch(() => setOwn((o) => o ?? { of: profileId, rel: recall(repo, profileId) ?? NOBODY }));
  }, [repo, profileId, setRel]);

  useEffect(load, [load]);

  const toggle = useCallback(async () => {
    if (!profileId || !rel || rel.isYou) return;
    const next = !rel.following;
    setRel({ ...rel, following: next });
    try {
      if (next) await repo.follow("profile", profileId);
      else await repo.unfollow("profile", profileId);
    } catch {
      setRel({ ...rel, following: !next });
      throw new Error("no se pudo guardar");
    }
  }, [repo, profileId, rel, setRel]);

  return { rel, loading: rel === null, toggle, reload: load };
}
