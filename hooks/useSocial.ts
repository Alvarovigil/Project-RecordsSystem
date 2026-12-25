"use client";

import { useEffect, useState } from "react";
import { useRepository } from "./useRepository";
import { repositoryKey } from "@/lib/data";
import { FAKE_SESSION } from "@/lib/dev-session";
import type { Features, LibraryRepository } from "@/lib/data/types";

/** una respuesta por backend y sesión: qué sabe hacer no cambia mientras se mira */
const asked = new WeakMap<LibraryRepository, Promise<Features>>();

function featuresOf(repo: LibraryRepository) {
  const had = asked.get(repo);
  if (had) return had;
  const p = repo.features();
  asked.set(repo, p);
  // un fallo no se queda guardado
  p.catch(() => asked.delete(repo));
  return p;
}

/** lo último que se supo: la segunda pieza de una pantalla no espera otra vez */
type Known = { key: string; base: LibraryRepository; repo: LibraryRepository; features: Features };
let known: Known | null = null;

/** con la sesión de mentira, las funciones entre personas tienen datos de ejemplo */
let dev: LibraryRepository | null = null;
let devOf: LibraryRepository | null = null;
async function withDev(repo: LibraryRepository) {
  if (dev && devOf === repo) return dev;
  const { devSocial } = await import("@/lib/dev-social");
  if (dev && devOf === repo) return dev;
  devOf = repo;
  dev = { ...repo, ...devSocial };
  return dev;
}

/** si tienes bloqueada a esta persona; solo lo sabes tú */
export function useBlocked(profileId: string) {
  const { repo, features } = useSocial();
  const [blocked, setBlocked] = useState(false);
  const can = features?.safety ?? false;
  useEffect(() => {
    if (!can) return setBlocked(false);
    let alive = true;
    repo
      .blockedProfiles()
      .then((all) => alive && setBlocked(all.some((p) => p.id === profileId)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [can, repo, profileId]);
  return [blocked, setBlocked] as const;
}

/**
 * Recomendar, bloquear e importar: el backend y qué sabe hacer.
 *
 * `features` es null hasta que se sabe. Lo que no está se esconde, y lo que
 * no se sabe todavía también: ningún botón que luego desaparezca.
 */
export function useSocial(): { repo: LibraryRepository; features: Features | null } {
  const base = useRepository();
  const key = repositoryKey();
  const [state, setState] = useState<Known | null>(null);

  useEffect(() => {
    if (known?.base === base) return setState(known);
    let alive = true;
    (async () => {
      const repo = FAKE_SESSION ? await withDev(base) : base;
      const features = await featuresOf(repo);
      if (known?.repo !== repo) known = { key, base, repo, features };
      if (alive) setState(known);
    })().catch(() => {});
    return () => {
      alive = false;
    };
  }, [base, key]);

  /* de otro backend (se acaba de entrar o salir) no vale. El mismo, reiniciado,
     sí: si se escondiera todo mientras se vuelve a preguntar, parpadearía */
  const now = state?.key === key ? state : null;
  return { repo: now?.repo ?? base, features: now?.features ?? null };
}
