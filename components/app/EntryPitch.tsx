"use client";

import { useState } from "react";
import GoogleMark from "@/components/ui/GoogleMark";
import { useSession } from "@/hooks/useSession";
import type { EntryAsk } from "@/lib/entry-door";
import { IN_APP_NOTE } from "@/lib/site";

/**
 * Lo que dice la invitación a entrar, en la ventana (`EntryWindow`) y en las
 * pantallas que son de cada cual (`EntryGate`).
 *
 * Dentro de Instagram y similares Google no deja entrar: allí, en vez del
 * botón, se dice cómo abrir la página en el navegador, igual que en /entrar.
 */
export default function EntryPitch({ ask, onLater }: { ask: EntryAsk; onLater?: () => void }) {
  const { signInWithGoogle } = useSession();
  const [going, setGoing] = useState(false);

  return (
    <div className={`px-6 pt-5 text-center md:px-8 md:pt-9 ${onLater ? "pb-4 md:pb-5" : "pb-6 max-md:pt-7 md:pb-9"}`}>
      <h2 className="text-title font-medium leading-tight text-paper [text-wrap:balance]">
        {ask.title ?? "Entra en Rackr Club"}
      </h2>
      <p className="mx-auto mt-2 max-w-[30ch] text-sub leading-relaxed text-content-secondary [text-wrap:balance]">
        {ask.body ?? "Crea tu colección, guarda lo que te guste y sigue a otra gente. Es gratis."}
      </p>
      <div className="mt-6">
        <button
          type="button"
          disabled={going}
          onClick={() => {
            setGoing(true);
            void signInWithGoogle(ask.next).finally(() => setTimeout(() => setGoing(false), 4000));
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
        {onLater && (
          <button
            type="button"
            onClick={onLater}
            className="pressable mt-1.5 flex h-11 w-full items-center justify-center rounded-full text-sub text-content-secondary transition-colors hover:text-paper"
          >
            Seguir mirando
          </button>
        )}
      </div>
    </div>
  );
}
