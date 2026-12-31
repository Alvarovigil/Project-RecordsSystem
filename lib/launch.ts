"use client";

import { SHELF_HREF, isShelf } from "@/lib/shelf-address";

/**
 * Which screen this launch began on.
 *
 * The opening screen is for a cold start — the app coming up from nothing —
 * and only for that. Arriving at the collection from Explorar is moving
 * inside an app that is already running, and a curtain there reads as a page
 * load. The difference is simply whether the document was opened on this
 * screen, so it is written down once, when the shell's code first runs, which
 * is before any soft navigation can have happened.
 */

/** todas las listas de la estantería son la misma pantalla, con otra dirección */
const screenOf = (pathname: string) => (isShelf(pathname) ? SHELF_HREF : pathname);

let entry: string | null = null;
/** the app has already moved off the screen it was opened on */
let moved = false;

/** Called at module scope by the shell, the first code that runs on the client. */
export function noteEntry() {
  if (entry === null && typeof window !== "undefined") entry = screenOf(window.location.pathname);
}

/** True when the document was opened on the screen that is asking. */
export function isColdEntry(): boolean {
  if (typeof window === "undefined") return false;
  noteEntry();
  return entry === screenOf(window.location.pathname);
}

/**
 * The shell reports every screen it shows. Once it has shown one that is not
 * the entry, the launch is over: coming back to the entry screen later is
 * moving inside the app too.
 */
export function noteScreen(pathname: string) {
  noteEntry();
  if (entry !== null && screenOf(pathname) !== entry) moved = true;
}

/**
 * True only while the document is still on the screen it was opened on, asked
 * for a given screen rather than for wherever the address happens to be: a
 * route's loading state renders before the address changes, so the address
 * would still name the screen being left.
 *
 * On the server there is no launch to speak of, and what the server paints is
 * by definition a document being opened: true, so the server's HTML and the
 * hydration of a cold start agree.
 */
export function isColdStartOn(pathname: string): boolean {
  if (typeof window === "undefined") return true;
  noteEntry();
  return !moved && entry === screenOf(pathname);
}

/**
 * La espera del arranque: la pone el servidor, y la quita la estantería una
 * vez, cuando lo que hay detrás está terminado. Vive aquí, fuera de React, para
 * que no se repita por mucho que la estantería se vuelva a montar.
 */
let lifted = false;
const waiting = new Set<() => void>();

export function liftBoot() {
  if (lifted) return;
  lifted = true;
  waiting.forEach((tell) => tell());
}

export const onBootLifted = (tell: () => void) => {
  waiting.add(tell);
  return () => void waiting.delete(tell);
};

/** Hay una espera delante: el arranque ha sido en esta pantalla y no se ha levantado. */
export const isBooting = (pathname: string) => !lifted && isColdStartOn(pathname);
