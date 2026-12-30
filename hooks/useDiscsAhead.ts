"use client";

import { useEffect, useRef } from "react";
import { coverFor } from "@/lib/cover";
import type { Vinyl } from "@/lib/types";
import { primeDiscs } from "@/lib/vinyl/find";
import { prepareDisc, prepareInks } from "@/lib/vinyl/ready";

/** lo que tiene que estarse quieto un disco delante para preparar su vinilo */
const STILL = 350;
/** al llegar, primero las portadas */
const ARRIVING = 1_200;
/** antes que el del centro, que así ya no pregunta */
const PRIMING = 500;

/**
 * El vinilo del disco que está en el centro, listo antes de abrirlo.
 *
 * De toda la estantería se trae de golpe lo que el servidor ya sabe, que no
 * gasta catálogo. Preguntarle a él, solo por aquel en el que se para, y uno cada
 * vez: tiene las consultas contadas para toda la app.
 */
export function useDiscsAhead(front: Vinyl | null, shelf: Vinyl[], on = true) {
  const ids = on ? shelf.flatMap((v) => v.discogsId ?? []).join() : "";
  useEffect(() => {
    if (!ids) return;
    const t = setTimeout(() => void primeDiscs(ids.split(",").map(Number)), PRIMING);
    return () => clearTimeout(t);
  }, [ids]);

  const id = on ? front?.discogsId : null;
  const cover = front ? coverFor(front) : "";
  const arrived = useRef(false);
  useEffect(() => {
    if (!id) return;
    const t = setTimeout(
      async () => {
        arrived.current = true;
        const answer = await prepareDisc(id);
        if ("disc" in answer && answer.disc?.photos.includes(null)) await prepareInks(cover);
      },
      arrived.current ? STILL : ARRIVING,
    );
    return () => clearTimeout(t);
  }, [id, cover]);
}
