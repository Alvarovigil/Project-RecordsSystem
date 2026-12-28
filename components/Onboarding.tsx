"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { resetRepository } from "@/lib/data";
import { useSession } from "@/hooks/useSession";
import { useDevice } from "@/hooks/useDevice";
import { TOUR_EVENT } from "@/lib/site";
import { FAKE_SESSION } from "@/lib/dev-session";
import { catchUp, openStart, patchStart, resumeSaves } from "@/lib/starter/save";

// solo se baja quien lo necesita: a los demás no les pesa
const Slides = dynamic(() => import("@/components/onboarding/Slides"), { ssr: false });
const Flow = dynamic(() => import("@/components/onboarding/Flow"), { ssr: false });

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
  const router = useRouter();
  const supabase = getSupabaseBrowserClient();
  const [open, setOpen] = useState<"start" | "tour" | null>(null);
  const userId = user?.id;
  const known = Boolean(profile);
  /** ya completado en esta visita: que un aviso de la sesión no lo vuelva a abrir */
  const finished = useRef(false);
  const signedIn = Boolean(session);

  useEffect(() => {
    // la sesión falsa de desarrollo no tiene fila en profiles: preguntar daba un 400
    if (!userId || !known || !supabase || !signedIn) return;
    let alive = true;
    // discos elegidos que se quedaron a medio guardar: se termina, se abra o no
    resumeSaves(userId);
    const ask = async () => {
      // Only a definite "no" opens it. A failed read must not put it in front
      // of someone who already went through; it is asked again, a little later.
      for (const wait of [0, 2000, 6000]) {
        if (wait) await new Promise((r) => setTimeout(r, wait));
        if (!alive) return;
        const { data, error } = await supabase.from("profiles").select("onboarded_at").eq("id", userId).maybeSingle();
        if (error) continue;
        if (!data || data.onboarded_at) return;
        // por donde iba, en este aparato o en otro
        await catchUp(userId);
        if (alive && !finished.current) setOpen("start");
        return;
      }
    };
    void ask();
    return () => {
      alive = false;
    };
  }, [userId, known, supabase, signedIn]);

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

  if (!open || !user || !profile) return null;

  // Recorded in the background: waiting on a round trip to dismiss a panel you
  // already finished with is the wrong trade, and if the write fails the worst
  // case is seeing the last step once more.
  const record = async () => {
    finished.current = true;
    if (!session || !supabase) return;
    for (const wait of [0, 2000, 6000]) {
      if (wait) await new Promise((r) => setTimeout(r, wait));
      const { error } = await supabase
        .from("profiles")
        .update({ onboarded_at: new Date().toISOString() })
        .eq("id", user.id);
      if (!error) return;
    }
  };

  /* La estantería se prepara debajo mientras dura la despedida: cuando se abre,
     ya está puesta con lo que se acaba de elegir. */
  const arrive = () => {
    void record();
    resetRepository();
    if (!window.location.pathname.startsWith("/coleccion")) router.push("/coleccion");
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
    <div role="dialog" aria-modal="true" aria-label="Bienvenida" className="fixed inset-0 z-[70]">
      <Flow
        profile={profile}
        googleAvatar={
          (user.user_metadata?.avatar_url as string | undefined) ??
          (user.user_metadata?.picture as string | undefined) ??
          null
        }
        dry={!session}
        onArrive={arrive}
        onDone={() => setOpen(null)}
      />
    </div>
  );
}
