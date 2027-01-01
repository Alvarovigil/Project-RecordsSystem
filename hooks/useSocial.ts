"use client";

import { useEffect, useState } from "react";
import { useRepository } from "./useRepository";
import { useWarm } from "./useWarm";
import { repositoryKey } from "@/lib/data";
import { FAKE_SESSION } from "@/lib/dev-session";
import { isOfficial } from "@/lib/official";
import type { Features, LibraryRepository, ShallowProfile } from "@/lib/data/types";

/** una respuesta por backend y sesión: qué sabe hacer no cambia mientras se mira */
const answers = new WeakMap<LibraryRepository, Promise<Features>>();

function featuresOf(repo: LibraryRepository) {
  const had = answers.get(repo);
  if (had) return had;
  const p = repo.features();
  answers.set(repo, p);
  // un fallo no se queda guardado
  p.catch(() => answers.delete(repo));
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

/** el backend de ahora y qué sabe hacer, preguntado una vez */
async function social(base: LibraryRepository): Promise<Known> {
  if (known?.base === base) return known;
  const key = repositoryKey();
  const repo = FAKE_SESSION ? await withDev(base) : base;
  const features = await featuresOf(repo);
  if (known?.repo !== repo) known = { key, base, repo, features };
  return known;
}

/**
 * A quién has bloqueado: una lectura para todo lo que hay en pantalla.
 *
 * Bloquear reinicia el backend y se relee. Y caduca al minuto, porque también
 * se puede haber bloqueado o desbloqueado desde otro dispositivo.
 */
const blockedBy = new WeakMap<LibraryRepository, { at: number; people: Promise<ShallowProfile[]> }>();
function blockedOf(repo: LibraryRepository) {
  const had = blockedBy.get(repo);
  if (had && Date.now() - had.at < 60_000) return had.people;
  // un bloqueo de antes a la cuenta de la casa no cuenta: ya no se la puede bloquear
  const people = repo.blockedProfiles().then((all) => all.filter((p) => !isOfficial(p.id)));
  blockedBy.set(repo, { at: Date.now(), people });
  people.catch(() => blockedBy.delete(repo));
  return people;
}
/** se ha desbloqueado sin reiniciar el backend: la próxima vez se pregunta */
export const forgetBlocked = (repo: LibraryRepository) => blockedBy.delete(repo);

/**
 * A quién has bloqueado, para no enseñarte lo suyo.
 *
 * Si no se sabe, o tarda más de tres segundos, a nadie: es un filtro, y no
 * puede dejar Explorar esperando.
 */
export function blockedPeople(base: LibraryRepository): Promise<ShallowProfile[]> {
  const read = social(base).then(({ repo, features }) => (features.safety ? blockedOf(repo) : []));
  const late = new Promise<ShallowProfile[]>((ok) => setTimeout(() => ok([]), 3000));
  return Promise.race([read, late]).catch(() => []);
}

/** si tienes bloqueada a esta persona; solo lo sabes tú */
export function useBlocked(profileId: string) {
  const { repo, features } = useSocial();
  const [blocked, setBlocked] = useState(false);
  const can = features?.safety ?? false;
  useEffect(() => {
    if (!can) return setBlocked(false);
    let alive = true;
    blockedOf(repo)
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
  const [asked, setState] = useState<Known | null>(null);
  const before = useWarm(() => known, null);
  const state = asked ?? before;

  useEffect(() => {
    if (known?.base === base) return setState(known);
    let alive = true;
    social(base)
      .then((now) => alive && setState(now))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [base, key]);

  /* de otro backend (se acaba de entrar o salir) no vale. El mismo, reiniciado,
     sí: si se escondiera todo mientras se vuelve a preguntar, parpadearía */
  const now = state?.key === key ? state : null;
  return { repo: now?.repo ?? base, features: now?.features ?? null };
}
