"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { resetRepository } from "@/lib/data";
import { useSession } from "@/hooks/useSession";
import { useDevice } from "@/hooks/useDevice";
import { TOUR_EVENT } from "@/lib/site";
import { FAKE_SESSION } from "@/lib/dev-session";
import { openStart, patchStart, readStart, resumeSaves } from "@/lib/starter/save";

// solo se baja quien lo necesita: a los demás no les pesa
const Slides = dynamic(() => import("@/components/onboarding/Slides"), { ssr: false });
const Flow = dynamic(() => import("@/components/onboarding/Flow"), { ssr: false });

const DAY = 24 * 60 * 60 * 1000;

/**
 * La primera vez después de entrar, y el paseo de «Cómo funciona».
 *
 * Aquí se decide si se abre; los pasos están en `onboarding/Flow`.
 *
 * "Have you been through this?" is a fact about the account, so it lives on the
 * account. It used to live in localStorage — which Safari purges after seven
 * days of not visiting, as anti-tracking policy that cannot tell a preference
 * from a tracker. The app therefore asked people their name again every week,
 * and again on every new device. A column answers it once, everywhere.
 */
export default function Onboarding() {
  const { user, profile, session } = useSession();
  const { isPhone } = useDevice();
  const supabase = getSupabaseBrowserClient();
  const [open, setOpen] = useState<"start" | "tour" | null>(null);
  const userId = user?.id;
  const known = Boolean(profile);

  useEffect(() => {
    // la sesión falsa de desarrollo no tiene fila en profiles: preguntar daba un 400
    if (!userId || !known || !supabase || !session) return;
    let alive = true;
    // discos elegidos que se quedaron a medio guardar: se termina, se abra o no
    resumeSaves(userId);
    supabase
      .from("profiles")
      .select("onboarded_at")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => {
        // Only a definite "no" opens it. A failed read must not put it in front
        // of someone who already went through — asking twice is worse than never.
        if (!alive || !data || data.onboarded_at) return;
        const { later } = openStart(userId);
        if (later && Date.now() - later < DAY) return;
        setOpen("start");
      });
    return () => {
      alive = false;
    };
  }, [userId, known, supabase, session]);

  // Desarrollo, con la sesión falsa: ?onboarding=1 lo abre desde el principio
  // y ?onboarding=<paso> en cualquiera. No se guarda nada.
  useEffect(() => {
    if (!FAKE_SESSION || session || !userId || !known) return;
    const at = new URLSearchParams(window.location.search).get("onboarding");
    if (!at) return;
    let alive = true;
    void import("@/components/onboarding/Flow").then(({ isStep, sample }) => {
      if (!alive) return;
      openStart(userId, true);
      patchStart(sample(isStep(at) ? at : "hola"));
      setOpen("start");
    });
    return () => {
      alive = false;
    };
  }, [session, userId, known]);

  // the tour, on request (Ajustes → Cómo funciona): the slides alone, and back
  useEffect(() => {
    const show = () => setOpen("tour");
    window.addEventListener(TOUR_EVENT, show);
    return () => window.removeEventListener(TOUR_EVENT, show);
  }, []);

  const close = useCallback(() => {
    setOpen(null);
    // the shell hosts this, so the page underneath re-reads its data
    resetRepository();
  }, []);

  if (!open || !user || !profile) return null;

  // Recorded in the background: waiting on a round trip to dismiss a panel you
  // already finished with is the wrong trade, and if the write fails the worst
  // case is being asked once more.
  const record = () => {
    if (!session) return;
    void supabase?.from("profiles").update({ onboarded_at: new Date().toISOString() }).eq("id", user.id).then();
  };

  /* «Luego» se respeta: vuelve una vez, al día siguiente y por donde iba. A la
     segunda ya es que no, y no se pregunta más. */
  const later = () => {
    if (readStart().start?.later) record();
    patchStart({ later: Date.now() });
    close();
  };

  if (open === "tour")
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Cómo funciona"
        className={
          isPhone
            ? "fixed inset-0 z-[70] bg-surface"
            : "fixed inset-0 z-[70] flex items-center justify-center bg-black/70 px-6 backdrop-blur-sm"
        }
      >
        <div
          className={
            isPhone
              ? "h-full"
              : "h-[620px] max-h-[86vh] w-[440px] max-w-full border border-line-overlay bg-surface-raised shadow-overlay"
          }
        >
          <Slides revisit onDone={() => setOpen(null)} />
        </div>
      </div>
    );

  return (
    <div role="dialog" aria-modal="true" aria-label="Bienvenida" className="fixed inset-0 z-[70] bg-surface">
      <Flow
        profile={profile}
        googleAvatar={
          (user.user_metadata?.avatar_url as string | undefined) ??
          (user.user_metadata?.picture as string | undefined) ??
          null
        }
        dry={!session}
        onLater={later}
        onDone={() => {
          record();
          close();
        }}
      />
    </div>
  );
}
