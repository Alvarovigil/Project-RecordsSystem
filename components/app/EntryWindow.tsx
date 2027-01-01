"use client";

import { useState } from "react";
import GoogleMark from "@/components/ui/GoogleMark";
import Sheet from "@/components/ui/Sheet";
import { useSession } from "@/hooks/useSession";
import type { EntryAsk } from "@/lib/entry-door";
import { IN_APP_NOTE } from "@/lib/site";

/**
 * Entrar, encima de lo que se estaba mirando.
 *
 * El título dice lo que se iba a hacer; cerrarla te deja donde estabas. Dentro
 * de Instagram y similares Google no deja entrar: allí, en vez del botón, se
 * dice cómo abrir la página en el navegador, igual que en /entrar.
 */
export default function EntryWindow({ ask, onClose }: { ask: EntryAsk | null; onClose: () => void }) {
  const { signInWithGoogle } = useSession();
  const [going, setGoing] = useState(false);
  // mientras se va, sigue diciendo lo que decía
  const [last, setLast] = useState<EntryAsk>({});
  if (ask && ask !== last) {
    setLast(ask);
    setGoing(false);
  }
  const title = last.title ?? "Entra en Rackr Club";

  return (
    <Sheet open={ask !== null} onClose={onClose} size="auto" width={380} bare label={title} veil={last.see ? "clear" : "full"}>
      <div className="px-6 pb-4 pt-5 text-center md:px-8 md:pb-5 md:pt-9">
        <h2 className="text-title font-medium leading-tight text-paper [text-wrap:balance]">{title}</h2>
        <p className="mx-auto mt-2 max-w-[30ch] text-sub leading-relaxed text-content-secondary [text-wrap:balance]">
          {last.body ?? "Crea tu colección, guarda lo que te guste y sigue a otra gente. Es gratis."}
        </p>
        <div className="mt-6">
          <button
            type="button"
            disabled={going}
            onClick={() => {
              setGoing(true);
              void signInWithGoogle(last.next).finally(() => setTimeout(() => setGoing(false), 4000));
            }}
            className="hide-in-app pressable flex h-12 w-full items-center justify-center gap-3 rounded-full bg-paper text-body font-medium text-ink transition-colors hover:bg-paper/88 disabled:opacity-60"
          >
            <GoogleMark />
            Entrar con Google
          </button>
          <p
            style={{ "--door-display": "block" } as React.CSSProperties}
            className="door-webview text-sub leading-relaxed text-paper"
          >
            {IN_APP_NOTE}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="pressable mt-1.5 flex h-11 w-full items-center justify-center rounded-full text-sub text-content-secondary transition-colors hover:text-paper"
          >
            Seguir mirando
          </button>
        </div>
      </div>
    </Sheet>
  );
}
