"use client";

import { useEffect, useState } from "react";
import { useRepository } from "@/hooks/useRepository";
import type { LibraryRepository } from "@/lib/data/types";
import { albumKey, type RecordThreads, type ThreadSource } from "@/lib/threads";

/** un minuto: ir y volver entre discos no vuelve a preguntar lo mismo */
const FRESH = 60_000;
type Asked = { at: number; answer: Promise<RecordThreads>; known?: RecordThreads };
const asked = new WeakMap<LibraryRepository, Map<string, Asked>>();

function ask(repo: LibraryRepository, source: ThreadSource) {
  const key = albumKey(source);
  let mine = asked.get(repo);
  if (!mine) asked.set(repo, (mine = new Map()));
  const known = mine.get(key);
  if (known && Date.now() - known.at < FRESH) return known.answer;
  const answer = repo.threadsOf(source);
  const entry: Asked = { at: Date.now(), answer };
  mine.set(key, entry);
  answer.then(
    (threads) => (entry.known = threads),
    // un fallo no se recuerda
    () => mine.delete(key),
  );
  return answer;
}

/** Quién tiene este disco y en qué racks está. */
export function useRecordThreads(source: ThreadSource | null) {
  const repo = useRepository();
  const [state, setState] = useState<{ key: string; threads: RecordThreads } | null>(null);
  const { title, artist } = source ?? { title: "", artist: "" };
  const key = title ? albumKey({ title, artist }) : "";

  useEffect(() => {
    if (!key) return;
    let alive = true;
    ask(repo, { title, artist }).then(
      (threads) => alive && setState({ key, threads }),
      // sin respuesta no hay nada que enseñar, y la próxima vez se vuelve a preguntar
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [repo, key, title, artist]);

  const here = state?.key === key ? state : null;
  return {
    // lo ya contestado sale en el primer fotograma: nada se coloca después
    threads: here?.threads ?? asked.get(repo)?.get(key)?.known ?? null,
  };
}
