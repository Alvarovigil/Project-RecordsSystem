"use client";

import { useEffect, useRef } from "react";
import { coverFor } from "@/lib/cover";
import type { Vinyl } from "@/lib/types";
import { prepareDisc, prepareInks } from "@/lib/vinyl/ready";

/** lo que tiene que estarse quieto un disco delante para preparar su vinilo */
const STILL = 350;
/** al llegar, primero las portadas */
const ARRIVING = 1_200;

/**
 * El vinilo del disco que está en el centro, listo antes de abrirlo.
 *
 * Quien pasa deprisa no pide nada: solo se prepara aquel en el que se para. Uno
 * solo cada vez: el catálogo tiene las consultas contadas para toda la app.
 */
export function useDiscsAhead(front: Vinyl | null, on = true) {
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
