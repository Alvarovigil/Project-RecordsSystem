"use client";

import { useCallback, useEffect, useState } from "react";
import { useRepository } from "@/hooks/useRepository";
import type { LibraryRepository } from "@/lib/data/types";
import { albumKey, type RecordThreads, type ThreadSource } from "@/lib/threads";

/** un minuto: ir y volver entre discos no vuelve a preguntar lo mismo */
const FRESH = 60_000;
const asked = new WeakMap<LibraryRepository, Map<string, { at: number; answer: Promise<RecordThreads> }>>();

function ask(repo: LibraryRepository, source: ThreadSource) {
  const key = albumKey(source);
  let mine = asked.get(repo);
  if (!mine) asked.set(repo, (mine = new Map()));
  const known = mine.get(key);
  if (known && Date.now() - known.at < FRESH) return known.answer;
  const answer = repo.threadsOf(source);
  mine.set(key, { at: Date.now(), answer });
  // un fallo no se recuerda
  answer.catch(() => mine.delete(key));
  return answer;
}

/** Quién tiene este disco, en qué racks está y con qué discos vive. */
export function useRecordThreads(source: ThreadSource | null) {
  const repo = useRepository();
  const [state, setState] = useState<{ key: string; threads: RecordThreads | null } | null>(null);
  const [again, setAgain] = useState(0);
  const { title, artist } = source ?? { title: "", artist: "" };
  const key = title ? albumKey({ title, artist }) : "";

  useEffect(() => {
    if (!key) return;
    let alive = true;
    ask(repo, { title, artist }).then(
      (threads) => alive && setState({ key, threads }),
      () => alive && setState({ key, threads: null }),
    );
    return () => {
      alive = false;
    };
  }, [repo, key, title, artist, again]);

  const here = state?.key === key ? state : null;
  return {
    threads: here?.threads ?? null,
    failed: Boolean(here && !here.threads),
    retry: useCallback(() => {
      setState(null);
      setAgain((n) => n + 1);
    }, []),
  };
}
