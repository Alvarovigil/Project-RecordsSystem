"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { moveUnderLayers, screenAddress } from "@/hooks/useBackToClose";
import { addressOf, findPlace, isShelf, LIST_PARAM, placeIn, type Place } from "@/lib/shelf-address";
import { EDIT_PARAM } from "@/lib/site";
import { repositoryKey, type List, type ListWithRecord } from "@/lib/data";

/**
 * Qué lista tienes delante, y su dirección.
 *
 * La dirección manda al llegar, al recargar y con «atrás»; al elegir una lista
 * manda la elección, y la dirección la sigue. Se escribe en el historial del
 * navegador, sin navegar: la estantería es la misma pantalla y no se vuelve a
 * montar. En la de ejemplo no hay direcciones, y la lista solo vive en la pantalla.
 */
export function useShelfPlace<K extends ListWithRecord>({
  lists,
  settled,
  kept,
  readKept,
  onLost,
}: {
  lists: List[];
  /** la red ya ha contestado: lo que no esté en `lists`, no está */
  settled: boolean;
  /** los racks de otras personas que guardas */
  kept: K[];
  /** volver a leerlos: el que se pide puede ser de hace un momento */
  readKept: () => Promise<unknown>;
  /** la dirección nombraba un rack que no está, o no se ha podido saber */
  onLost: (why: "gone" | "unread") => void;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const asked = params.get(LIST_PARAM);
  const editing = params.get(EDIT_PARAM);

  const [place, setPlace] = useState<Place & { how: "push" | "replace" }>(() => ({
    ...placeIn(pathname, asked ?? editing),
    how: "replace",
  }));

  const found = useMemo(() => findPlace(place, lists, kept), [place, lists, kept]);
  const id = (found?.mine ?? found?.kept)?.id;
  const address = found ? addressOf(found.mine ?? found.kept, lists) : null;

  // con el id apuntado, renombrarlo no lo pierde
  if (id && place.id !== id) setPlace({ ...place, id });

  const url = `${pathname}|${asked ?? ""}|${editing ?? ""}`;
  const [seen, setSeen] = useState(url);
  if (seen !== url) {
    setSeen(url);
    // la que ha puesto la propia elección ya está a la vista; otra es «atrás» o un enlace
    if (asked || editing || pathname !== address) setPlace({ ...placeIn(pathname, asked ?? editing), how: "replace" });
    else if (place.how === "push") setPlace({ ...place, how: "replace" });
  }

  /* un solo sitio escribe la dirección, y solo la última que se ha querido */
  const turn = useRef<object | null>(null);
  const { how } = place;
  useEffect(() => {
    turn.current = null;
    // `?editar=` la limpia quien abre la edición
    if (!address || !isShelf(pathname) || repositoryKey() === "visitor" || editing || (pathname === address && !asked)) return;
    const mine = (turn.current = {});
    moveUnderLayers(() => {
      if (turn.current !== mine) return;
      turn.current = null;
      const next = new URL(screenAddress(), window.location.origin);
      if (next.pathname === address && !next.searchParams.has(LIST_PARAM)) return;
      next.pathname = address;
      next.searchParams.delete(LIST_PARAM);
      window.history[how === "push" ? "pushState" : "replaceState"](null, "", next.pathname + next.search);
    });
  }, [address, pathname, asked, editing, how]);

  // lo que se ha llegado a ver y ya no está lo has quitado tú: no hace falta decirlo
  const met = useRef(new Set<string>());
  useEffect(() => {
    if (!id) return;
    met.current.add(id);
    if (address) met.current.add(address);
  }, [id, address]);

  const lost = useRef(onLost);
  const read = useRef(readKept);
  useEffect(() => {
    lost.current = onLost;
    read.current = readKept;
  });

  const home = useCallback(() => setPlace({ path: "", how: "replace" }), []);
  /** el sitio que se ha buscado ya entre los guardados de ahora mismo */
  const [searched, setSearched] = useState<Place | null>(null);
  const absent = !found && settled && place.path !== "";
  useEffect(() => {
    if (!absent || searched === place) return;
    // lo acabas de borrar o de dejar de guardar: no hay nada que preguntar
    if (place.id && met.current.has(place.id)) return home();
    let alive = true;
    read.current().then(
      () => alive && setSearched(place),
      () => {
        if (!alive) return;
        lost.current("unread");
        home();
      },
    );
    return () => {
      alive = false;
    };
  }, [absent, searched, place, home]);
  useEffect(() => {
    if (!absent || searched !== place) return;
    if (!met.current.has(pathname) && !editing) lost.current("gone");
    home();
  }, [absent, searched, place, home, pathname, editing]);

  /** elegir una lista: la de antes queda en «atrás» */
  const go = useCallback((listId: string) => setPlace({ path: listId, id: listId, how: "push" }), []);
  const addressFor = (listId: string) => {
    const list = lists.find((l) => l.id === listId);
    return list ? addressOf(list, lists) : null;
  };

  return {
    /** la tuya que hay delante */
    mine: found?.mine ?? null,
    /** o la de otra persona */
    kept: found?.kept ?? null,
    /** ya se sabe cuál es: antes, enseñar una sería enseñar otra */
    known: Boolean(found) || (settled && place.path === ""),
    go,
    /** a tu colección, sin dejar detrás la que no se ha podido abrir */
    home,
    addressFor,
  };
}
