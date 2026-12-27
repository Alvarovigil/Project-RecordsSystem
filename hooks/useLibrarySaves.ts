"use client";

import { useCallback, useMemo, useRef } from "react";
import { ToastIcon, useToast } from "@/components/ui/Toast";
import type { SaySave, useLibrary } from "@/hooks/useLibrary";
import { isWished, type Collection } from "@/lib/collections";
import type { List, ListVisibility } from "@/lib/data";
import type { Vinyl } from "@/lib/types";

/** las listas de la biblioteca, con la forma que hablan las hojas */
export const collectionsOf = (lists: List[], idsOf: (id: string) => string[]): Collection[] =>
  lists.map((l) => ({
    id: l.id,
    name: l.title,
    vinylIds: idsOf(l.id),
    sortBy: l.sortBy,
    kind: l.kind,
    visibility: l.visibility,
    sharedBy: l.sharedBy,
  }));

/**
 * Lo que el buscador necesita de tu biblioteca: qué tienes, guardar, deshacer
 * y crear un rack. Lo usan la estantería y el buscador de las demás pantallas
 * (`SearchHost`), para que guardar sea lo mismo en las dos.
 */
export function useLibrarySaves(lib: ReturnType<typeof useLibrary>) {
  const toast = useToast();
  /* la biblioteca del último render: los «Deshacer» se ejecutan segundos
     después, desde cierres que vieron otra */
  const libRef = useRef(lib);
  libRef.current = lib;

  const { lists, idsOf, releases, readLibrary: read } = lib;
  const collections = useMemo(() => collectionsOf(lists, idsOf), [lists, idsOf]);

  /** los discos que tienes de verdad, estén en el rack que estén: sin los
   *  deseos ni los que solo están en el rack de otra persona */
  const mine = useMemo(() => {
    const here = new Set(collections.filter((c) => !c.sharedBy).flatMap((c) => c.vinylIds));
    return releases.filter((v) => here.has(v.id) && !isWished(collections, v.id));
  }, [collections, releases]);

  /** los buscadores, antes de guardar: con los racks leídos de verdad */
  const readLibrary = useCallback(async () => {
    const now = await read();
    return now && { collections: collectionsOf(now.lists, (id) => now.items[id] ?? []), vinilos: now.releases };
  }, [read]);

  const membershipOf = (vinylId: string) => {
    const l = libRef.current;
    return {
      inLibrary: l.releases.some((v) => v.id === vinylId),
      lists: l.lists.filter((x) => l.idsOf(x.id).includes(vinylId)).map((x) => x.id),
    };
  };

  /**
   * Deshacer un añadido es volver a donde estaba, no alternar.
   *
   * Cada guardado deja aquí dónde estaba ese disco justo antes, y `undoAdd` lo
   * devuelve exactamente ahí: fuera de la biblioteca si era nuevo, de vuelta a
   * deseos si venía de deseos, fuera del rack si no.
   */
  const addedBefore = useRef(new Map<string, { inLibrary: boolean; lists: string[] }>());
  const saveToList = (v: Vinyl, listId: string, say?: SaySave) => {
    addedBefore.current.set(`${listId}:${v.id}`, membershipOf(v.id));
    return lib.saveToList(v, listId, say);
  };
  const undoAdd = (vinylId: string, listId: string, quiet?: boolean) => {
    const key = `${listId}:${vinylId}`;
    const before = addedBefore.current.get(key);
    addedBefore.current.delete(key);
    const v = libRef.current.releases.find((x) => x.id === vinylId);
    if (!before || !v) return void lib.removeFromList(listId, vinylId, { quiet });
    void lib.restoreRecord(v, before, { quiet });
  };

  const createList = async (name: string, visibility?: ListVisibility, description?: string) => {
    const id = await lib.createList({
      title: name,
      ...(description ? { description } : {}),
      ...(visibility ? { visibility } : {}),
    });
    toast.show(visibility === "private" ? `«${name}» creado: solo lo ves tú` : `«${name}» creado`, {
      media: { icon: ToastIcon.list },
    });
    return id;
  };

  return { libRef, collections, mine, readLibrary, membershipOf, saveToList, undoAdd, createList };
}
