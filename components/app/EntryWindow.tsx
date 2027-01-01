"use client";

import { useState } from "react";
import Sheet from "@/components/ui/Sheet";
import type { EntryAsk } from "@/lib/entry-door";
import EntryPitch from "./EntryPitch";

/**
 * Entrar, encima de lo que se estaba mirando.
 *
 * El título dice lo que se iba a hacer; cerrarla te deja donde estabas.
 */
export default function EntryWindow({ ask, onClose }: { ask: EntryAsk | null; onClose: () => void }) {
  // mientras se va, sigue diciendo lo que decía
  const [last, setLast] = useState<EntryAsk>({});
  if (ask && ask !== last) setLast(ask);

  return (
    <Sheet open={ask !== null} onClose={onClose} size="auto" width={380} bare label={last.title ?? "Entra en Rackr Club"}>
      <EntryPitch ask={last} onLater={onClose} />
    </Sheet>
  );
}
