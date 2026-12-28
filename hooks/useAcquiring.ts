"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ACQUIRE } from "@/lib/acquire-motion";
import { dropHeld, withHeld, type Held } from "@/lib/held-list";
import type { Vinyl } from "@/lib/types";

/** `left`: ya no está en la lista de verdad. `over`: ya se ha ido de la vista */
type Going = Held<Vinyl> & { left: boolean; over: boolean };

/** guardar puede tardar más que la despedida: solo se suelta cuando ha pasado lo uno y lo otro */
function settle(held: Going[], list: Vinyl[]): Going[] {
  let next = held;
  for (const h of held) {
    const here = list.some((v) => v.id === h.item.id);
    // ya había salido y está otra vez: ha vuelto
    if (here && h.left) next = next.filter((x) => x !== h);
    else if (!here && h.over) next = dropHeld(next, h.item.id) as Going[];
    else if (!here && !h.left) next = next.map((x) => (x.item.id === h.item.id ? { ...x, left: true } : x));
  }
  return next;
}

/** por si guardar no contesta nunca: el disco vuelve a verse */
const GIVE_UP_MS = 8000;

/**
 * «Ya lo tengo» en una cuadrícula: se guarda en el acto, y el disco se queda en
 * su sitio lo que dura la celebración. Se pueden marcar varios seguidos.
 *
 * `list` es lo que se pinta, `ids` los que se están yendo (`acquired` en
 * `RecordTile`) y `acquire` lo que se pulsa. Si no se guarda, o se deshace, el
 * disco vuelve sin más.
 */
export function useAcquiring(list: Vinyl[], listId: string, save: (v: Vinyl) => Promise<boolean>) {
  const [held, setHeld] = useState<Going[]>([]);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const all = timers.current;
    return () => all.forEach(clearTimeout);
  }, []);
  // otra lista delante: los que se iban eran de la de antes
  useEffect(() => setHeld((h) => (h.length ? [] : h)), [listId]);
  useEffect(() => setHeld((h) => settle(h, list)), [list, held]);

  const shown = useMemo(() => (held.length ? withHeld(list, held) : list), [list, held]);
  const ids = useMemo(() => new Set(held.map((h) => h.item.id)), [held]);

  const acquire = (v: Vinyl) => {
    const at = shown.findIndex((x) => x.id === v.id);
    if (at < 0 || ids.has(v.id)) return;
    const later = (ms: number, then: (h: Going[]) => Going[]) => {
      const t = setTimeout(() => {
        timers.current.delete(t);
        setHeld(then);
      }, ms);
      timers.current.add(t);
    };
    setHeld((h) => [...h, { item: v, at, left: false, over: false }]);
    later(ACQUIRE.ms, (h) => h.map((x) => (x.item.id === v.id ? { ...x, over: true } : x)));
    later(GIVE_UP_MS, (h) => h.filter((x) => x.item.id !== v.id || x.left));
    // no se ha guardado: el check no era verdad, y el disco vuelve en el acto
    void save(v).then((ok) => {
      if (!ok) setHeld((h) => h.filter((x) => x.item.id !== v.id));
    });
  };
  return { list: shown, ids, acquire };
}
