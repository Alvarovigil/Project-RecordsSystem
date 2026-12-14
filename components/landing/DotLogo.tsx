"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

/**
 * The wordmark in dots, at the foot of the page (108's footer logo).
 *
 * Sampled from /logo.svg onto a grid; each dot is a spring the pointer (or a
 * finger) pushes away, as 108's `push` mode does: within a reach of
 * max(130px, 12.5 % of the width) a smoothstep of the distance sets both how
 * far a dot moves (up to 3.4 spacings) and how hot it wants to be. Heat blends
 * its colour from faint to paper — so the halo fades out with no rim — rises
 * fast and cools slowly, leaving a trail. At rest the dots are faint, a
 * ground for the row of facts set over them. `dent(x, y)` presses
 * the dots under a point — where a falling sleeve lands. The canvas keeps the
 * logo's proportion from the server's HTML, so nothing moves when it draws.
 *
 * It only runs while something is moving and it is on screen; at most 2× the
 * pixels. Under reduced motion it is drawn once and does not react.
 */
export type DotLogoHandle = { dent: (clientX: number, clientY: number) => void };

const RATIO = 984 / 249;
type Dot = { hx: number; hy: number; x: number; y: number; vx: number; vy: number; h: number };

const DotLogo = forwardRef<DotLogoHandle, { pointerArea: React.RefObject<HTMLElement | null> }>(function DotLogo(
  { pointerArea },
  handle,
) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const api = useRef<DotLogoHandle>({ dent: () => {} });
  useImperativeHandle(handle, () => ({ dent: (x, y) => api.current.dent(x, y) }), []);

  useEffect(() => {
    const cv = canvas.current;
    const area = pointerArea.current;
    if (!cv || !area) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let dots: Dot[] = [];
    let W = 0;
    let H = 0;
    let step = 6;
    let raf = 0;
    // the paper token, and how much of it a dot has at rest (heat takes it to full)
    const paper = getComputedStyle(document.documentElement).getPropertyValue("--paper-rgb").trim();
    const REST = 0.07;
    let visible = false;
    let px = -1e4;
    let py = -1e4;
    let disposed = false;
    const img = new Image();

    const build = () => {
      W = cv.clientWidth;
      H = W / RATIO;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      step = Math.max(4, W / 210);
      const cols = Math.floor(W / step);
      const rows = Math.floor(H / step);
      if (!cols || !rows) return;
      const sample = document.createElement("canvas");
      sample.width = cols;
      sample.height = rows;
      const sctx = sample.getContext("2d", { willReadFrequently: true });
      if (!sctx || !img.complete || !img.naturalWidth) return;
      sctx.drawImage(img, 0, 0, cols, rows);
      const data = sctx.getImageData(0, 0, cols, rows).data;
      dots = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (data[(r * cols + c) * 4 + 3] > 110) {
            const hx = (c + 0.5) * step;
            const hy = (r + 0.5) * step;
            dots.push({ hx, hy, x: hx, y: hy, vx: 0, vy: 0, h: 0 });
          }
        }
      }
      draw();
    };

    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      const rad = step * 0.32;
      ctx.fillStyle = `rgb(${paper} / ${REST})`;
      ctx.beginPath();
      for (const d of dots) {
        if (d.h > 0.01) continue;
        ctx.moveTo(d.x + rad, d.y);
        ctx.arc(d.x, d.y, rad, 0, Math.PI * 2);
      }
      ctx.fill();
      for (const d of dots) {
        if (d.h <= 0.01) continue;
        ctx.fillStyle = `rgb(${paper} / ${(REST + (1 - REST) * d.h).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, rad * (1 + d.h * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }
    };

    // per frame, as 108 runs it: springs and heat in frame steps
    const tick = () => {
      raf = 0;
      const reach = Math.max(130, W * 0.125);
      const push = step * 3.4;
      let energy = 0;
      for (const d of dots) {
        const dx = d.hx - px;
        const dy = d.hy - py;
        const dist = Math.hypot(dx, dy);
        let tx = d.hx;
        let ty = d.hy;
        let heat = 0;
        if (dist < reach && dist > 0.01) {
          const e = 1 - dist / reach;
          heat = e * e * (3 - 2 * e);
          tx += (dx / dist) * push * heat;
          ty += (dy / dist) * push * heat;
        }
        d.vx = (d.vx + (tx - d.x) * 0.08) * 0.78;
        d.vy = (d.vy + (ty - d.y) * 0.08) * 0.78;
        d.x += d.vx;
        d.y += d.vy;
        d.h += (heat - d.h) * (heat > d.h ? 0.3 : 0.08);
        energy += Math.abs(d.vx) + Math.abs(d.vy) + Math.abs(heat - d.h) + Math.abs(tx - d.x) + Math.abs(ty - d.y);
      }
      draw();
      if (visible && energy > 0.05) raf = requestAnimationFrame(tick);
    };
    const wake = () => {
      if (!raf && visible && !reduced) raf = requestAnimationFrame(tick);
    };

    const toLocal = (clientX: number, clientY: number) => {
      const r = cv.getBoundingClientRect();
      return [clientX - r.left, clientY - r.top];
    };
    const move = (e: PointerEvent) => {
      [px, py] = toLocal(e.clientX, e.clientY);
      wake();
    };
    const leave = () => {
      px = py = -1e4;
    };
    api.current.dent = (clientX, clientY) => {
      if (reduced) return;
      const [x, y] = toLocal(clientX, clientY);
      const reach = Math.max(70, W * 0.06);
      for (const d of dots) {
        const dist = Math.hypot(d.hx - x, d.hy - y);
        if (dist < reach) {
          const e = 1 - dist / reach;
          d.vy += e * step * 2.2;
          d.h = Math.max(d.h, e * e * (3 - 2 * e));
        }
      }
      wake();
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) wake();
    });
    io.observe(cv);
    const ro = new ResizeObserver(() => build());
    ro.observe(cv);
    img.onload = () => !disposed && build();
    img.src = "/logo.svg";
    if (!reduced) {
      area.addEventListener("pointermove", move);
      area.addEventListener("pointerleave", leave);
      area.addEventListener("pointercancel", leave);
    }
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerleave", leave);
      area.removeEventListener("pointercancel", leave);
    };
  }, [pointerArea]);

  return (
    <canvas
      ref={canvas}
      aria-hidden
      className="block w-full"
      style={{ aspectRatio: `${RATIO}` }}
    />
  );
});

export default DotLogo;
