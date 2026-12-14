"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * A layer that drifts against the scroll, for depth: 108's `data-parallax`.
 *
 * While the element crosses the window — from its top meeting the bottom
 * edge to its bottom leaving the top — it travels from `+innerHeight·k/2` to
 * `−innerHeight·k/2`, linearly, and follows that target with a lag of about
 * 0.4s (their `scrub: .4`). `phone: "off"` keeps it still under 768px, as
 * `data-parallax-phone="off"` does; "half" halves it there. Nothing moves
 * under prefers-reduced-motion.
 *
 * One scroll listener and one requestAnimationFrame for every layer on the
 * page; each frame reads every layer first, then writes only transforms.
 */

type Layer = { el: HTMLElement; k: number; phone: "off" | "half"; y: number };

const layers = new Set<Layer>();
let frame = 0;
let last = 0;
let phone = false;

function tick(now: number) {
  frame = 0;
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
  last = now;
  const vh = window.innerHeight;
  // 0.4s of scrub: most of the way there in that time
  const follow = 1 - Math.exp(-dt / 0.13);
  let moving = false;
  const moves: [Layer, number][] = [];
  layers.forEach((l) => {
    const k = phone ? (l.phone === "off" ? 0 : l.k / 2) : l.k;
    const r = l.el.getBoundingClientRect();
    // where it would be without the drift
    const top = r.top - l.y;
    const p = Math.min(1, Math.max(0, (vh - top) / (vh + r.height)));
    const target = vh * k * 0.5 * (1 - 2 * p);
    const y = Math.abs(target - l.y) < 0.1 ? target : l.y + (target - l.y) * follow;
    if (y !== target) moving = true;
    moves.push([l, y]);
  });
  for (const [l, y] of moves) {
    l.y = y;
    l.el.style.transform = y ? `translate3d(0, ${y.toFixed(2)}px, 0)` : "";
  }
  if (moving) schedule();
  else last = 0;
}
function schedule() {
  if (!frame) frame = requestAnimationFrame(tick);
}
function resize() {
  phone = window.innerWidth < 768;
  schedule();
}

function add(layer: Layer) {
  if (layers.size === 0) {
    phone = window.innerWidth < 768;
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", resize);
  }
  layers.add(layer);
  schedule();
}
function remove(layer: Layer) {
  layers.delete(layer);
  layer.el.style.transform = "";
  if (layers.size === 0) {
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", resize);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
  }
}

export default function useParallax<T extends HTMLElement>(k: number, { phone = "half" }: { phone?: "off" | "half" } = {}) {
  const layer = useRef<Layer | null>(null);

  const ref = useCallback(
    (el: T | null) => {
      if (layer.current) remove(layer.current);
      layer.current = null;
      if (!el) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      layer.current = { el, k, phone, y: 0 };
      add(layer.current);
    },
    [k, phone],
  );

  useEffect(
    () => () => {
      if (layer.current) remove(layer.current);
    },
    [],
  );

  return ref;
}
