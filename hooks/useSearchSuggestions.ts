"use client";

import { useEffect, useState } from "react";
import { useRepository } from "@/hooks/useRepository";
import { useSession } from "@/hooks/useSession";
import { blockedPeople } from "@/hooks/useSocial";
import type { ListWithRecord, SuggestedProfile } from "@/lib/data/types";

/** a quién y qué mirar antes de escribir nada en «Personas» o en «Racks» */
export function useSearchSuggestions(wanted: boolean) {
  const repo = useRepository();
  const me = useSession().user?.id;
  const [people, setPeople] = useState<SuggestedProfile[]>([]);
  const [racks, setRacks] = useState<ListWithRecord[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "done" | "failed">("idle");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!wanted) return;
    let alive = true;
    setState((s) => (s === "done" ? s : "loading"));
    Promise.all([Promise.allSettled([repo.suggestedProfiles(), repo.popularLists()]), blockedPeople(repo)])
      .then(([[p, l], blocked]) => {
        if (!alive) return;
        const out = new Set(blocked.map((b) => b.id));
        if (me) out.add(me);
        if (p.status === "fulfilled") setPeople(p.value.filter((x) => !out.has(x.id)).slice(0, 8));
        if (l.status === "fulfilled") setRacks(l.value.filter((x) => !out.has(x.ownerId)).slice(0, 8));
        setState(p.status === "rejected" && l.status === "rejected" ? "failed" : "done");
      })
      .catch(() => alive && setState("failed"));
    return () => {
      alive = false;
    };
  }, [wanted, repo, me, attempt]);

  return { people, racks, state, retry: () => setAttempt((n) => n + 1) };
}
