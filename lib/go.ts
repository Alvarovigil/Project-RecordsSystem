"use client";

import { useSyncExternalStore } from "react";
import { departLayers, screenAddress } from "@/hooks/useBackToClose";

/**
 * Ir de una pantalla a otra. La única manera.
 *
 * Lo pulsado queda marcado en el mismo toque (`data-going`) y lo que hubiera
 * abierto encima —un buscador, una hoja— sigue puesto hasta que la pantalla
 * nueva, o su esqueleto, está pintada. Entonces, y antes de que el navegador
 * pinte, se llama a `done`, que lo cierra. Así entre una y otra nunca asoma la
 * de debajo. Quien navega de verdad es `GoHost`, que vive en el armazón y sabe
 * cuándo ha llegado.
 */
export type Going = {
  /** lo pulsado, para marcarlo */
  from?: Element | null;
  /** la pantalla ya está puesta: cerrar lo que la tapaba */
  done?: () => void;
};

type Trip = { to: string; origin: string; from: Element | null; done?: () => void; started: boolean };
type Navigate = (href: string, how: "push" | "replace") => void;

/** pantallas que no se tienen de antemano: sin red no hay adónde ir */
const NEEDS_NET = /^\/(u|disco|artista)\//;

let trip: Trip | null = null;
let host: Navigate | null = null;
let noNet: () => void = () => {};
const listeners = new Set<() => void>();

function set(next: Trip | null) {
  trip?.from?.removeAttribute("data-going");
  trip = next;
  trip?.from?.setAttribute("data-going", "");
  listeners.forEach((fn) => fn());
}

const addressOf = (href: string) => {
  const url = new URL(href, window.location.href);
  return url.pathname + url.search;
};

export function go(href: string, { from = null, done }: Going = {}, fallback?: Navigate) {
  const to = addressOf(href);
  const here = screenAddress();
  // dos toques en lo mismo son uno
  if (trip?.to === to) return;
  if (to === here && !trip) {
    // ya se está en ella: lo que la tapa se quita y nada más
    if (done) done();
    else window.scrollTo({ top: 0, behavior: "instant" });
    return;
  }
  // sin red se dice y todo sigue como estaba, en vez de acabar en el error del navegador
  if (host && navigator.onLine === false && NEEDS_NET.test(to)) return noNet();
  const mine: Trip = { to, origin: here, from, done, started: false };
  // fuera del armazón (la portada, una página suelta) no hay a quién esperar
  const navigate = host ?? fallback;
  if (!navigate) return window.location.assign(href);
  if (host) set(mine);
  departLayers((how) => {
    // otro enlace ha salido mientras tanto: manda ese
    if (host && trip !== mine) return;
    mine.started = true;
    navigate(href, how);
  });
  if (!host) done?.();
}

/** lo más que se tapa una pantalla que no acaba de aparecer */
const BLANK_MAX = 3000;

/** GoHost: ya no se espera a nada. O se ha llegado, o se ha echado atrás. */
export function settleTrip() {
  const mine = trip;
  if (!mine?.started) return;
  const arrive = () => {
    if (trip !== mine) return;
    const { to, origin, done } = mine;
    set(null);
    const here = screenAddress();
    if (here === to || here !== origin) done?.();
  };
  /* Si se toca mientras la precarga viene de camino, Next pone la página un
     instante sin nada dentro. Lo que la tapa espera a que haya pantalla. */
  if (!mine.done || document.querySelector("main")) return arrive();
  const stop = () => {
    seen.disconnect();
    clearTimeout(late);
    arrive();
  };
  const seen = new MutationObserver(() => document.querySelector("main") && stop());
  seen.observe(document.body, { childList: true, subtree: true });
  const late = setTimeout(stop, BLANK_MAX);
}

/** el viaje en marcha cerrará lo que hay encima cuando haya pantalla */
export const willClose = () => Boolean(trip?.started && trip.done);

export function hostTrips(navigate: Navigate, offline: () => void) {
  host = navigate;
  noNet = offline;
  return () => {
    if (host === navigate) host = null;
    set(null);
  };
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

/** A qué pantalla se está yendo, para que una barra la señale ya. */
export const useGoingTo = () =>
  useSyncExternalStore(
    subscribe,
    () => trip?.to.split("?")[0] ?? null,
    () => null,
  );
