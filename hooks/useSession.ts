"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { safeNext } from "@/lib/safe-next";
import { endSession, startGoogleSignIn } from "@/lib/auth";
import type { Session } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { resetRepository, setAuthenticated } from "@/lib/data";
import { forgetImport } from "@/lib/import-runner";
import { forgetDevice } from "@/lib/forget-device";
import type { Profile } from "@/lib/data/types";
import { FAKE_SESSION, FAKE_USER } from "@/lib/dev-session";
import { DEMO_PROFILE } from "@/lib/demo";
import { PROFILE_EVENT } from "@/lib/site";
import { leaveLayers } from "@/hooks/useBackToClose";

/** de quién era la sesión la última vez que se supo; sin definir, aún no */
let lastUser: string | null | undefined;
let lastProfile: Profile | null = null;
/** tu perfil, si alguna pantalla ya lo ha leído: para no esperarlo otra vez al cambiar de una a otra */
export const knownProfile = () => (FAKE_SESSION ? DEMO_PROFILE : lastProfile);

/**
 * Who is using the app.
 *
 * Signed out — or with Supabase not configured at all — the app keeps working
 * on the local backend, so nothing here is allowed to block the interface.
 */
export function useSession() {
  const supabase = getSupabaseBrowserClient();
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));

  useEffect(() => {
    if (!supabase) return;
    let alive = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setSession(data.session);
      setAuthenticated(Boolean(data.session));
      setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setAuthenticated(Boolean(next)); // the backend depends on being signed in
      /* Supabase avisa a cada suscriptor al suscribirse, y otra vez al renovar
         el permiso o al volver a la pestaña. Reiniciar los datos en todos esos
         casos los releía enteros por cada botón que aparecía en pantalla; solo
         hace falta cuando la persona es otra. */
      const who = next?.user.id ?? null;
      if (lastUser !== undefined && lastUser !== who) {
        // se ha salido en otra pestaña, o ha entrado otra persona
        if (lastUser) void forgetDevice();
        forgetImport(); // la que estuviera en marcha era de otra persona
        resetRepository();
      }
      if (lastProfile?.id !== who) lastProfile = null;
      lastUser = who;
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [supabase]);

  useEffect(() => {
    if (!supabase || !session) {
      setProfile(null);
      return;
    }
    let alive = true;
    supabase
      .from("profiles")
      .select("id, username, display_name, avatar_url")
      .eq("id", session.user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive || !data) return;
        lastProfile = {
          id: data.id,
          username: data.username,
          displayName: data.display_name,
          avatarUrl: data.avatar_url,
        };
        setProfile(lastProfile);
      });
    return () => {
      alive = false;
    };
  }, [supabase, session]);

  // guardado desde Ajustes o desde el perfil: la cara de la barra cambia con él
  useEffect(() => {
    const onSaved = (e: Event) => {
      lastProfile = (e as CustomEvent<Profile>).detail;
      setProfile(lastProfile);
    };
    window.addEventListener(PROFILE_EVENT, onSaved);
    return () => window.removeEventListener(PROFILE_EVENT, onSaved);
  }, []);

  /**
   * Always ask which account.
   *
   * Google's default is to reuse whichever session the browser already has,
   * silently — one tap and you are in, as somebody. That is fine when a person
   * has one account and quietly wrong when they have two: the phone signs you
   * into the wrong shelf, and the only visible way out is to sign out of
   * Google entirely. `prompt=select_account` costs one screen and makes the
   * choice explicit, which is the correct trade for an app whose whole content
   * is personal.
   */
  /**
   * `next` is where to come back to after Google. Typed loosely on purpose:
   * this is handed straight to onClick in a dozen places, so it usually
   * receives a click event, which is ignored.
   */
  const signInWithGoogle = useCallback(async (next?: unknown) => {
    if (!supabase) return;
    // cómo se entra lo decide lib/auth (web hoy, nativo el día de la app)
    // y se vuelve a donde se estaba: entrar desde un perfil no es irse de él
    await startGoogleSignIn(supabase, typeof next === "string" && next ? next : placeToReturn());
  }, [supabase]);

  const signOut = useCallback(async () => {
    await endSession(supabase);
    // the cached library goes with the session: nobody should open this phone
    // and find the last person's collection painted for a second
    await forgetDevice();
    setAuthenticated(false);
    resetRepository();
    // una carga entera a propósito: que no quede nada de la sesión en memoria
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/";
  }, [supabase]);

  // building the signed-in interface without signing in: see lib/dev-session.ts
  const faking = FAKE_SESSION && !session;

  return {
    available: Boolean(supabase) || faking,
    loading: faking ? false : loading,
    session,
    user: faking ? FAKE_USER : session?.user ?? null,
    profile: faking ? DEMO_PROFILE : profile,
    signInWithGoogle,
    signOut,
  };
}

/** la pantalla de ahora, si es una a la que tenga sentido volver ya con cuenta */
function placeToReturn(): string | undefined {
  const { pathname, search } = window.location;
  if (pathname === "/" || /^\/(entrar|instalar|demo)(\/|$)/.test(pathname)) return undefined;
  return pathname + search;
}

/**
 * Somebody looking without an account, on a site that has accounts.
 *
 * They have no collection, so nothing on screen should talk to them about
 * "tu colección" — the local preview shelf is a sample, not theirs. False while
 * the session is still being read, so a signed-in visit never flashes the
 * visitor wording first.
 */
export function useIsVisitor() {
  const { available, loading, user } = useSession();
  return available && !loading && !user;
}

/**
 * The one answer every «+», «Guardar» and «Añadir» gives a visitor.
 *
 * Without an account there is no collection to write to — only the sample
 * shelf, which is nobody's and which Colección does not even show them. So a
 * write gesture is a request to come in: `gate()` sends them to /entrar and
 * returns true, and the caller stops there, without writing and without a
 * «guardado» toast. One function so no button has to work this out alone.
 */
export function useEntryGate() {
  const { available, loading, user } = useSession();
  const enter = useEnter();
  /* `back.buscar`: la frase del buscador desde el que se llama. Viaja en la
     dirección (`?buscar=`), así «atrás» y el `next` de /entrar vuelven a
     abrirlo con ella (F8). */
  return useCallback((back?: { buscar?: string }) => {
    // no accounts on this site (the local-only app), or a real one: write
    if (!available || user) return false;
    // Still reading the session: nothing is written, and nobody is sent
    // anywhere either — a signed-in person tapping in that instant would
    // otherwise go through the door and bounce back. The tap is simply
    // dropped; the session lands in a moment and the next one counts.
    if (loading) return true;
    enter(back);
    return true;
  }, [available, loading, user, enter]);
}

/**
 * A la puerta, sin mirar si aquí parece que hay sesión: para cuando es el
 * servidor quien dice que ya no la hay.
 */
export function useEnter() {
  const router = useRouter();
  return useCallback((back?: { buscar?: string }) => {
    // se llama desde dentro de una capa (el escáner): primero salen sus
    // entradas, o la vuelta atrás del cierre se traga la navegación
    leaveLayers(() => {
      keepSearchInAddress(back?.buscar);
      router.push(entryHref());
    });
  }, [router]);
}

/**
 * Whether a write must not happen right now: signed out, or not known yet.
 *
 * useIsVisitor is false while the session loads, which is right for wording
 * (a member never flashes the visitor's sentences) and wrong for writing: a
 * write in that instant would go to whichever backend happened to be built,
 * possibly the visitor's sample shelf. For writes, unknown counts as no.
 */
export function useWriteBlocked() {
  const { available, loading, user } = useSession();
  return available && (loading || !user);
}

/**
 * /entrar, remembering where the person was.
 *
 * Somebody who taps «Seguir» on a profile and signs in should land back on
 * that profile, not on an empty shelf of their own with the thing they wanted
 * to do three screens away. The path rides to /entrar as `next`, and from
 * there to the auth callback, which already refuses anything off-site.
 */
export function entryHref() {
  if (typeof window === "undefined") return "/entrar";
  const here = window.location.pathname + window.location.search;
  if (here.startsWith("/entrar")) return "/entrar";
  return `/entrar?next=${encodeURIComponent(here)}`;
}

/** The address parameter that reopens the shelf's search with a phrase. */
export const SEARCH_PARAM = "buscar";

/** `?escanear=1` en la colección: abre el escáner directamente (desde un «nada encontrado»). */
export const SCAN_PARAM = "escanear";

/**
 * Writes `?buscar=<frase>` onto the entry we are leaving, so that both «atrás»
 * and the `next` of /entrar come back to it. Runs inside `leaveLayers`, once
 * the layers' entries are out and history sits on the page itself. Next's own
 * state goes with it untouched (`__NA`), so the router does not re-render the
 * page under a new query in the instant before it leaves: the query is only
 * read when somebody comes back to this entry.
 *
 * So the router does not see `?buscar=` here: `useSearchParams` keeps the old
 * address until the next navigation, and nothing on this page reacts to it.
 * It is read on the way back — «atrás» restores this entry, or /entrar's
 * `next` navigates to it — which is a navigation, and then the page sees it.
 */
function keepSearchInAddress(phrase?: string) {
  const q = phrase?.trim();
  if (!q || typeof window === "undefined") return;
  const url = new URL(window.location.href);
  url.searchParams.set(SEARCH_PARAM, q);
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
}

/** the `next` /entrar was given, if it is a path on this site */
export function nextFromEntry(): string | null {
  if (typeof window === "undefined") return null;
  const next = new URLSearchParams(window.location.search).get("next");
  return next ? safeNext(next) : null;
}
