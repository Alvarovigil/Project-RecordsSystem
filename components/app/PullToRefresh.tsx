"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDevice } from "@/hooks/useDevice";
import { layersBusy } from "@/hooks/useBackToClose";
import { Spinner } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { haptic } from "@/lib/platform";

/** hasta dónde hay que tirar, y hasta dónde baja el círculo por más que se tire */
const ENOUGH = 64;
const MOST = 92;
/** menos que esto y no da tiempo a ver que ha pasado algo */
const AT_LEAST_MS = 600;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Tirar hacia abajo para ver lo nuevo.
 *
 * La página no rebota (globals.css), así que el gesto del navegador tampoco
 * está, y con la aplicación instalada no había manera de volver a preguntar.
 * La página baja con el dedo y en el hueco aparece el círculo. Se mueven sin
 * pasar por React: un render por cada movimiento se nota.
 */
export default function PullToRefresh({ onRefresh }: { onRefresh: () => Promise<unknown> | void }) {
  const { isPhone } = useDevice();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const puck = useRef<HTMLDivElement>(null);
  const latest = useRef(onRefresh);
  useEffect(() => {
    latest.current = onRefresh;
  });

  useEffect(() => {
    if (!isPhone) return;
    let from: { x: number; y: number } | null = null;
    let pulled = 0;
    let running = false;
    let alive = true;

    const page = document.querySelector("main");
    const rest = () => {
      // quieta, sin `transform`: atraparía lo que se abre fijo desde ella
      if (page && !running && !pulled) page.style.transform = page.style.transition = "";
    };
    const place = (y: number, settle: boolean) => {
      const el = puck.current;
      if (!el || !page) return;
      page.style.transition = settle ? "transform var(--d-base) var(--ease-out)" : "none";
      page.style.transform = `translate3d(0, ${y}px, 0)`;
      if (settle && !y) setTimeout(rest, 400);
      el.style.transition = settle ? "transform var(--d-base) var(--ease-out), opacity var(--d-base) var(--ease-out)" : "none";
      el.style.transform = `translate3d(-50%, ${y * 0.82}px, 0) rotate(${settle ? 0 : y * 3}deg)`;
      el.style.opacity = String(Math.min(1, y / 40));
    };
    const start = (e: TouchEvent) => {
      from = null;
      pulled = 0;
      if (running || e.touches.length !== 1 || window.scrollY > 0 || layersBusy()) return;
      // en un panel, el gesto es del panel
      if ((e.target as Element).closest?.("[role=dialog]")) return;
      from = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };
    const move = (e: TouchEvent) => {
      if (!from) return;
      const dy = e.touches[0].clientY - from.y;
      const dx = Math.abs(e.touches[0].clientX - from.x);
      // de lado es un carril; hacia arriba, bajar por la página
      if (!pulled && (dx > Math.abs(dy) || dy < 0)) {
        if (dx > 8 || dy < -8) from = null;
        return;
      }
      if (window.scrollY > 0) {
        from = null;
        pulled = 0;
        return place(0, true);
      }
      if (dy < 10 && !pulled) return;
      // cuanto más se tira, más cuesta
      const next = Math.max(0, MOST * (1 - Math.exp(-(dy - 10) / 110)));
      if (pulled < ENOUGH && next >= ENOUGH) haptic("tick");
      pulled = next;
      place(pulled, false);
    };
    const end = async () => {
      if (!from) return;
      from = null;
      const go = pulled >= ENOUGH;
      pulled = 0;
      if (!go) return place(0, true);
      running = true;
      setBusy(true);
      place(ENOUGH, true);
      const [did] = await Promise.allSettled([latest.current(), wait(AT_LEAST_MS)]);
      running = false;
      if (!alive) return;
      setBusy(false);
      place(0, true);
      if (did.status === "rejected") toast.show("No se ha podido actualizar. Mira tu conexión.", { tone: "error" });
    };

    window.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", end);
    window.addEventListener("touchcancel", end);
    return () => {
      alive = false;
      running = false;
      pulled = 0;
      rest();
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", end);
      window.removeEventListener("touchcancel", end);
    };
  }, [isPhone, toast]);

  if (!isPhone) return null;
  return createPortal(
    <div
      ref={puck}
      role="status"
      aria-label={busy ? "Actualizando" : undefined}
      className="pointer-events-none fixed left-1/2 z-40 flex h-10 w-10 items-center justify-center rounded-full bg-surface-overlay text-paper opacity-0 shadow-popover"
      style={{ top: "calc(var(--safe-top) - 40px)", transform: "translate3d(-50%, 0, 0)" }}
    >
      {busy ? (
        <Spinner size={18} />
      ) : (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
          <path d="M14.6 9a5.6 5.6 0 1 1-1.7-4M13.2 1.9v3.3H9.9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </div>,
    document.body,
  );
}
