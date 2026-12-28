"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useOnce } from "@/hooks/useOnce";

/**
 * Una ayuda que sale una vez y señala algo.
 *
 * Un globo pequeño debajo de un control que no se explica solo («…» en una
 * ficha). Se ve la primera vez que aparece ese control, una sola vez por
 * persona y dispositivo, y se va con cualquier toque o a los ocho segundos.
 * Nunca bloquea: no hay fondo oscuro ni nada que haya que cerrar para seguir.
 *
 * El control se marca con `data-coach="<id>"`; el globo lo busca, se coloca
 * debajo y se alinea con su borde derecho (los controles que lo necesitan
 * viven arriba a la derecha).
 */
export default function Coachmark({
  id,
  text,
  enabled = true,
  delay = 900,
  align = "right",
}: {
  /** «right»: el control está en una esquina; «center»: en medio de la barra */
  align?: "right" | "center";
  id: string;
  text: string;
  /** solo cuando el control está en pantalla y tiene sentido */
  enabled?: boolean;
  /** se espera a que la pantalla se asiente: lo primero es mirar */
  delay?: number;
}) {
  const [seen, markSeen] = useOnce(`coach.${id}`);
  const [rect, setRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    if (!enabled || seen !== false) return;
    let gone = false;
    const show = setTimeout(() => {
      const el = document.querySelector(`[data-coach="${id}"]`);
      if (!el || gone) return;
      // si encima hay otra capa (una hoja, una ficha) que no lo contiene, hoy no
      const layers = [...document.querySelectorAll('[aria-modal="true"]')];
      if (layers.some((layer) => !layer.contains(el))) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.bottom < 0 || r.top > window.innerHeight) return;
      setRect(r);
    }, delay);
    return () => {
      gone = true;
      clearTimeout(show);
    };
  }, [enabled, seen, id, delay]);

  const visible = Boolean(rect) && enabled && seen === false;

  useEffect(() => {
    if (!visible) return;
    const dismiss = () => markSeen();
    const timer = setTimeout(dismiss, 8000);
    // el toque que lo cierra sigue su camino: si era el «…», se abre el menú
    window.addEventListener("pointerdown", dismiss, { capture: true, once: true });
    window.addEventListener("scroll", dismiss, { capture: true, once: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", dismiss, { capture: true });
      window.removeEventListener("scroll", dismiss, { capture: true });
    };
  }, [visible, markSeen]);

  if (!visible || !rect || typeof document === "undefined") return null;

  const W = Math.min(260, window.innerWidth - 24);
  const centre = rect.left + rect.width / 2;
  const left =
    align === "center"
      ? Math.min(Math.max(12, centre - W / 2), window.innerWidth - 12 - W)
      : Math.max(12, Math.min(rect.right - W, window.innerWidth - 12 - W));
  // la punta, siempre debajo del centro del control
  const tip = Math.min(Math.max(14, centre - left - 5), W - 24);

  return createPortal(
    <div
      role="status"
      className="coachmark pointer-events-none fixed z-[65]"
      style={{ top: rect.bottom + 10, left, width: W }}
    >
      <span
        aria-hidden
        className="absolute -top-[5px] h-2.5 w-2.5 rotate-45 rounded-[2px] bg-paper"
        style={{ left: tip }}
      />
      <p className="relative rounded-[14px] bg-paper px-3.5 py-2.5 text-sub leading-snug text-ink shadow-[0_10px_30px_rgba(0,0,0,0.45)]">
        {text}
      </p>
    </div>,
    document.body,
  );
}
