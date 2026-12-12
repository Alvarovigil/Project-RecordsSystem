"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * A layer that drifts against the scroll, for depth.
 *
 * One scroll listener and one requestAnimationFrame for every layer on the
 * page (the same pattern as StickyMark): each frame reads where its panel is
 * and writes a transform — nothing else, never a layout property.
 *
 * `amount` is a percentage of the PANEL's height (the nearest ancestor with
 * `data-parallax`), not of the layer's own: a 60px chip moving 12 % of itself
 * is invisible, 12 % of the room it floats in is depth. `p` runs from -1 (the
 * panel's centre at the top of the window) to 1 (at the bottom), so the layer
 * sits at rest when the panel is centred.
 *
 * Scaled by `--parallax` (0 under prefers-reduced-motion: nothing registers
 * and nothing moves) and halved on touch, where the hand is already moving
 * the page and the drift reads as lag.
 */

type Layer = { el: HTMLElement; root: HTMLElement; amount: number };

const layers = new Set<Layer>();
let frame = 0;
let factor = 1;

function paint() {
  frame = 0;
  const vh = window.innerHeight;
  // every read first, then every write: no layout forced between layers
  const moves: [HTMLElement, string][] = [];
  layers.forEach(({ el, root, amount }) => {
    const r = root.getBoundingClientRect();
    // off screen by more than a screen: leave it where it was
    if (r.bottom < -vh || r.top > vh * 2) return;
    const p = Math.max(-1, Math.min(1, (r.top + r.height / 2 - vh / 2) / ((vh + r.height) / 2)));
    const px = (factor * amount * p * r.height) / 100;
    moves.push([el, `translate3d(0, ${px.toFixed(1)}px, 0)`]);
  });
  for (const [el, t] of moves) el.style.transform = t;
}
function schedule() {
  if (!frame) frame = requestAnimationFrame(paint);
}

function add(layer: Layer) {
  if (layers.size === 0) {
    const css = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--parallax"));
    const touch = window.matchMedia("(pointer: coarse)").matches;
    factor = (Number.isFinite(css) ? css : 1) * (touch ? 0.5 : 1);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
  }
  layers.add(layer);
  schedule();
}
function remove(layer: Layer) {
  layers.delete(layer);
  if (layers.size === 0) {
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", schedule);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }
}

export default function useParallax<T extends HTMLElement>(amount: number) {
  const layer = useRef<Layer | null>(null);

  const ref = useCallback(
    (el: T | null) => {
      if (layer.current) remove(layer.current);
      layer.current = null;
      if (!el) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const root = (el.parentElement?.closest("[data-parallax]") as HTMLElement | null) ?? el.parentElement;
      if (!root) return;
      layer.current = { el, root, amount };
      add(layer.current);
    },
    [amount],
  );

  useEffect(
    () => () => {
      if (layer.current) remove(layer.current);
    },
    [],
  );

  return ref;
}
