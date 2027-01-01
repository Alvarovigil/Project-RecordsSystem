"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { safeNext } from "@/lib/safe-next";
import { endSession, startGoogleSignIn } from "@/lib/auth";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { hasStoredSession, resetRepository, setAuthenticated } from "@/lib/data";
import { openEntry, type EntryAsk } from "@/lib/entry-door";
import { forgetImport } from "@/lib/import-runner";
import { forgetDevice } from "@/lib/forget-device";
import type { Profile } from "@/lib/data/types";
import { FAKE_SESSION, FAKE_USER } from "@/lib/dev-session";
import { DEMO_PROFILE } from "@/lib/demo";
import { PROFILE_EVENT } from "@/lib/site";
import { screenAddress } from "@/hooks/useBackToClose";
import { go } from "@/lib/go";
import { useWarm } from "@/hooks/useWarm";

/** de quién era la sesión la última vez que se supo; sin definir, aún no */
let lastUser: string | null | undefined;
let lastProfile: Profile | null = null;
let lastSession: Session | null | undefined;
/** tu perfil, si alguna pantalla ya lo ha leído: para no esperarlo otra vez al cambiar de una a otra */
export const knownProfile = () => (FAKE_SESSION ? DEMO_PROFILE : lastProfile);

/* Lo piden a la vez la barra y cada botón de la pantalla: una sola lectura
   para todos los que coinciden. */
type Asking = { id: string; read: Promise<Profile | null> };
let asking: Asking | null = null;
function profileOf(supabase: SupabaseClient, id: string) {
  if (asking?.id === id) return asking.read;
  const mine: Asking = {
    id,
    read: (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url")
        .eq("id", id)
        .maybeSingle();
      return data && { id: data.id, username: data.username, displayName: data.display_name, avatarUrl: data.avatar_url };
    })().finally(() => {
      if (asking === mine) asking = null;
    }),
  };
  asking = mine;
  return mine.read;
}

/**
 * Who is using the app.
 *
 * Signed out — or with Supabase not configured at all — the app keeps working
 * on the local backend, so nothing here is allowed to block the interface.
 */
export function useSession() {
  const supabase = getSupabaseBrowserClient();
  const [own, setSession] = useState<Session | null>(null);
  const [read, setProfile] = useState<Profile | null>(null);
  const [waiting, setLoading] = useState(Boolean(supabase));
  /* una pantalla que se abre después ya lo sabe: si cada una volviera a
     esperarlo, enseñaría un momento lo de quien tiene (o no tiene) cuenta */
  const before = useWarm(() => lastSession, undefined);
  const session = waiting ? (before ?? null) : own;
  const loading = waiting && before === undefined;
  const me = useWarm(knownProfile, null);
  const profile = read ?? (me && me.id === session?.user.id ? me : null);

  useEffect(() => {
    if (!supabase) return;
    let alive = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setSession((lastSession = data.session));
      setAuthenticated(Boolean(data.session));
      setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession((lastSession = next));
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
    if (!supabase || !own) {
      setProfile(null);
      return;
    }
    let alive = true;
    void profileOf(supabase, own.user.id).then((data) => {
      if (!alive || !data) return;
      lastProfile = data;
      setProfile(data);
    });
    return () => {
      alive = false;
    };
  }, [supabase, own]);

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
 * a stored session is still being read, so a signed-in visit never flashes the
 * visitor wording first; with none stored there is nothing to wait for, and the
 * answer is there from the first render after hydration.
 */
export function useIsVisitor() {
  const { available, loading, user } = useSession();
  const stored = useSyncExternalStore(never, hasStoredSession, yes);
  return available && !user && !(loading && stored);
}
const never = () => () => {};
const yes = () => true;

/** Lo que hace falta saber para abrir la ventana desde un gesto. */
type Back = {
  /** la frase del buscador desde el que se llama: con `next` se vuelve a él */
  buscar?: string;
};

/**
 * La respuesta de cada «+», «Guardar» y «Seguir» a quien no tiene cuenta.
 *
 * Sin cuenta no hay colección en la que escribir: solo la de ejemplo, que no es
 * de nadie. `gate("guardar este disco")` abre la ventana de entrar encima de
 * donde se esté y devuelve true: quien llama se para ahí, sin escribir y sin
 * decir «guardado». Una sola función, para que ningún botón lo decida por su
 * cuenta.
 *
 * @param para lo que se iba a hacer, para el título: «Entra para …»
 */
export function useEntryGate() {
  const { available, loading, user } = useSession();
  const visitor = useIsVisitor();
  const enter = useEnter();
  return useCallback((para: string, back?: Back) => {
    // no accounts on this site (the local-only app), or a real one: write
    if (!available || user) return false;
    // Still reading a stored session: nothing is written, and nobody is asked
    // to sign in either. The tap is simply dropped; the session lands in a
    // moment and the next one counts.
    if (loading && !visitor) return true;
    enter(para, back);
    return true;
  }, [available, loading, user, visitor, enter]);
}

/**
 * A la puerta, sin mirar si aquí parece que hay sesión: para cuando es el
 * servidor quien dice que ya no la hay.
 */
export function useEnter() {
  const router = useRouter();
  return useCallback((para: string, back?: Back) => {
    const next = whereNow(back?.buscar);
    const ask: EntryAsk = { title: `Entra para ${para}`, next };
    if (openEntry(ask)) return;
    // aquí no hay ventana: a su página. Se llama desde dentro de una capa (el
    // escáner): primero salen sus entradas, o la vuelta atrás del cierre se
    // traga la navegación
    go(`/entrar?next=${encodeURIComponent(next)}`, {}, (to, how) => router[how](to));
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
 * Donde se está ahora, para volver ya con cuenta.
 *
 * Con un disco abierto encima es la dirección del disco, que es lo que se
 * estaba mirando. Desde el buscador, la de la pantalla con su frase
 * (`?buscar=`), que lo vuelve a abrir.
 */
function whereNow(phrase?: string) {
  const q = phrase?.trim();
  if (!q) return window.location.pathname + window.location.search;
  const url = new URL(screenAddress(), window.location.origin);
  url.searchParams.set(SEARCH_PARAM, q);
  return url.pathname + url.search;
}

/** The address parameter that reopens the shelf's search with a phrase. */
export const SEARCH_PARAM = "buscar";

/** `?escanear=1` en la colección: abre el escáner directamente (desde un «nada encontrado»). */
export const SCAN_PARAM = "escanear";

/** the `next` /entrar was given, if it is a path on this site */
export function nextFromEntry(): string | null {
  if (typeof window === "undefined") return null;
  const next = new URLSearchParams(window.location.search).get("next");
  return next ? safeNext(next) : null;
}
