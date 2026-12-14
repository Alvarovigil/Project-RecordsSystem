"use client";

import { useEffect, useRef } from "react";

/**
 * A row that runs on its own and can be thrown (108's words-marquee).
 *
 * It cruises left at 36 px/s. Grab it and it follows the hand, the speed of
 * the drag blended in (`v = v·.6 + dx/dt·.4`); let go and it flies off at that
 * speed (capped at ±4000 px/s), then settles back to cruising at a rate of
 * 1.6/s, in the direction of the last throw. The track holds two copies of the
 * row and wraps at half its width, so there is no seam.
 *
 * Runs only while on screen. Under reduced motion it never moves by itself:
 * the hand still can. `media` lets a phone fall back to native scrolling (and
 * is followed when a tablet turns across it); `hold` stops the cruise while a
 * mouse is over the row or the keyboard is in it, for a row of things to read.
 */
const CRUISE = 36;
const CAP = 4000;
const SETTLE = 1.6;

export default function useDragMarquee<T extends HTMLElement, U extends HTMLElement>({
  media,
  hold = false,
}: { media?: string; hold?: boolean } = {}) {
  const box = useRef<T>(null);
  const track = useRef<U>(null);

  useEffect(() => {
    const el = box.current;
    const row = track.current;
    if (!el || !row) return;
    if (!media) return run(el, row, hold);
    const mq = window.matchMedia(media);
    let stop = mq.matches ? run(el, row, hold) : undefined;
    const change = () => {
      stop?.();
      stop = mq.matches ? run(el, row, hold) : undefined;
    };
    mq.addEventListener("change", change);
    return () => {
      mq.removeEventListener("change", change);
      stop?.();
    };
  }, [media, hold]);

  return { box, track };
}

/** the row, running: returns what stops it */
function run(el: HTMLElement, row: HTMLElement, hold: boolean) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let x = 0;
  let dir = -1;
  let v = still ? 0 : -CRUISE;
  let half = row.scrollWidth / 2;
  let dragging = false;
  let lastX = 0;
  let lastT = 0;
  let raf = 0;
  let prev = 0;
  let visible = false;
  let held = false;

  const paint = () => {
    if (half > 0) x = ((x % half) - half) % half;
    row.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
  };
  const tick = (t: number) => {
    raf = requestAnimationFrame(tick);
    const dt = prev ? Math.min(0.05, (t - prev) / 1000) : 0;
    prev = t;
    if (!dragging) {
      const target = still || held ? 0 : dir * CRUISE;
      v += (target - v) * Math.min(1, dt * SETTLE);
      x += v * dt;
    }
    paint();
  };
  const start = () => {
    if (raf) return;
    prev = 0;
    raf = requestAnimationFrame(tick);
  };
  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };

  const down = (e: PointerEvent) => {
    dragging = true;
    lastX = e.clientX;
    lastT = performance.now();
    el.setPointerCapture(e.pointerId);
    start();
  };
  const move = (e: PointerEvent) => {
    if (!dragging) return;
    const now = performance.now();
    const dx = e.clientX - lastX;
    const dt = Math.max(1, now - lastT) / 1000;
    v = v * 0.6 + (dx / dt) * 0.4;
    x += dx;
    lastX = e.clientX;
    lastT = now;
    paint();
  };
  const up = () => {
    if (!dragging) return;
    dragging = false;
    v = Math.max(-CAP, Math.min(CAP, v));
    if (Math.abs(v) > 1) dir = Math.sign(v);
    if (!visible) stop();
  };

  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) start();
    else if (!dragging) stop();
  });
  io.observe(el);
  const ro = new ResizeObserver(() => {
    half = row.scrollWidth / 2;
  });
  ro.observe(row);

  const enter = (e: PointerEvent) => {
    if (e.pointerType === "mouse") held = true;
  };
  const leave = () => {
    held = el.contains(document.activeElement);
  };
  const focusIn = () => {
    held = true;
  };
  const focusOut = (e: FocusEvent) => {
    held = el.matches(":hover") || el.contains(e.relatedTarget as Node | null);
  };

  el.addEventListener("pointerdown", down);
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
  if (hold) {
    el.addEventListener("pointerenter", enter);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("focusin", focusIn);
    el.addEventListener("focusout", focusOut);
  }
  return () => {
    stop();
    io.disconnect();
    ro.disconnect();
    el.removeEventListener("pointerdown", down);
    el.removeEventListener("pointermove", move);
    el.removeEventListener("pointerup", up);
    el.removeEventListener("pointercancel", up);
    el.removeEventListener("pointerenter", enter);
    el.removeEventListener("pointerleave", leave);
    el.removeEventListener("focusin", focusIn);
    el.removeEventListener("focusout", focusOut);
    row.style.transform = "";
  };
}
