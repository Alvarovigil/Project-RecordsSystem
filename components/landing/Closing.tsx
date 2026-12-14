"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import EntryDoor from "./EntryDoor";
import Footer from "./Footer";
import { RevealLines } from "./Reveal";
import { src } from "./Device";
import type { DotLogoHandle } from "./DotLogo";
import useParallax from "./useParallax";
import cierre from "@/public/landing/09-cierre.webp";

/**
 * R7 · the close (108's «One payment. Own it all.»), and the foot under it.
 *
 * The brand's line, huge, and a glass card that bites its baseline with what
 * Rackr does and what it costs: nothing. As in 108, the line stays put and the
 * card drifts (0.06, still on a phone). Ours has descenders: centred, the
 * glass rests a quarter of an em under the baseline, and at the top of its
 * travel it reaches the baseline and no further — it may take the tail of
 * the «g», never the letter. Move the pointer through it — or tap, on a
 * phone — and a sleeve jumps out, spins and falls onto the dotted wordmark
 * below, which gives where it lands, once; the sleeve bounces off and falls
 * on through, fading: the toy version of «your collection grows». Under
 * reduced motion nothing falls.
 */
const DOES = [
  "Escanea el código de barras y añade el disco",
  "Canciones, año, sello y edición de cada uno",
  "Busca y ordena tus vinilos",
  "Tu lista de deseos, siempre a mano",
  "Sigue a tus amigos y a otros coleccionistas",
  "Mira quién tiene el disco que buscas",
  "Comparte tus colecciones",
];

const FALLING = [
  "fleetwood-mac-rumours-526351",
  "rosalia-motomami-23206178",
  "tame-impala-currents-7252111",
  "etta-james-at-last-5466884",
  "gorillaz-demon-days-36145336",
  "noga-erez-the-vandalist-31803860",
  "eagles-hotel-california-1571555",
  "dire-straits-brothers-in-arms-2462721",
];

export default function Closing() {
  const wrap = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const logo = useRef<DotLogoHandle>(null);
  const drift = useParallax<HTMLDivElement>(0.06, { phone: "off" });

  useFallingSleeves(wrap, stage, layer, logo);

  return (
    <div ref={wrap} className="relative">
      {/* on a phone the bottom padding leaves room under the card for the music pill */}
      <section
        ref={stage}
        aria-labelledby="cierre-title"
        className="land-pad relative flex flex-col items-center pb-[calc(var(--land-s-lg)+var(--safe-bottom)+64px)] pt-[var(--land-s-lg)] text-center md:pb-[var(--land-s-lg)]"
      >
        {/* far behind the glass, so it has something to blur. The layers, from
            the back: the photo, the line, the falling sleeves, the card — a
            sleeve passes behind the glass, never over «Entrar con Google» */}
        <div aria-hidden className="absolute inset-x-0 bottom-0 top-1/3 z-0 overflow-hidden [mask-image:radial-gradient(closest-side,#000,transparent)]">
          <Image src={cierre} alt="" fill sizes="100vw" placeholder="blur" className="photo-stage object-cover opacity-70" />
        </div>

        <div className="flex w-full flex-col items-center">
          <RevealLines
            id="cierre-title"
            className="text-land-display relative z-10 mb-[var(--land-rest)]"
            lines={[{ text: "Tu colección.", className: "text-[var(--land-muted)]" }, { text: "Tu gente." }]}
          />

          <div
            ref={drift}
            className="relative z-30 w-full max-w-[var(--land-card-w)] rounded-section bg-[var(--land-glass)] p-6 text-left backdrop-blur-[20px] backdrop-saturate-[1.4]"
          >
            <div className="flex items-baseline justify-between">
              <span className="text-body text-paper">Rackr Club</span>
              <span className="text-body text-paper">Gratis</span>
            </div>
            <ul className="mt-4 space-y-2.5 rounded-lg bg-[var(--land-glass-well)] p-4 text-sub text-paper/85">
              {DOES.map((d) => (
                <li key={d} className="flex gap-2.5">
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden className="mt-[3px] shrink-0 text-paper">
                    <path d="M2.5 7.4 L5.6 10.5 L11.5 3.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {d}
                </li>
              ))}
            </ul>
            <div className="mt-5 [&_.door-pointer_button]:w-full [&_.door-pointer_button]:justify-center [&_.door-pointer_button]:rounded-full">
              <EntryDoor variant="closing" />
            </div>
            <p className="mono mt-4 text-center text-sub text-[var(--land-muted)]">Sin anuncios · No te pedimos tarjeta</p>
          </div>
        </div>
      </section>

      <Footer logo={logo} />

      <div ref={layer} aria-hidden className="pointer-events-none absolute inset-0 z-20 overflow-hidden" />
    </div>
  );
}

/* ─────────────────────────────────────────────────────── the falling sleeves */

type Body = { el: HTMLImageElement; x: number; y: number; vx: number; vy: number; rot: number; spin: number; born: number; hit: number };

const GRAVITY = 2600;
const MAX = 6;

function useFallingSleeves(
  wrap: React.RefObject<HTMLDivElement | null>,
  stage: React.RefObject<HTMLElement | null>,
  layer: React.RefObject<HTMLDivElement | null>,
  logo: React.RefObject<DotLogoHandle | null>,
) {
  useEffect(() => {
    const root = wrap.current;
    const area = stage.current;
    const box = layer.current;
    if (!root || !area || !box) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const bodies: Body[] = [];
    let raf = 0;
    let prev = 0;
    let next = 0;
    let travelled = 0;
    let lastX = 0;
    let lastY = 0;
    let lastSpawn = 0;

    let canvas: Element | null = null;
    /** where the dots of the wordmark start, in the layer's coordinates */
    const floor = (r: DOMRect) => {
      canvas ??= root.querySelector("footer canvas");
      if (!canvas) return r.height;
      const c = canvas.getBoundingClientRect();
      return c.top - r.top + c.height * 0.18;
    };

    const spawn = (clientX: number, clientY: number) => {
      if (bodies.length >= MAX) return;
      const r = root.getBoundingClientRect();
      const size = 64 + Math.random() * 32;
      const el = document.createElement("img");
      el.src = src(FALLING[next++ % FALLING.length]);
      el.alt = "";
      el.width = el.height = Math.round(size);
      el.style.cssText = `position:absolute;left:0;top:0;width:${size}px;height:${size}px;border-radius:var(--r-sleeve);object-fit:cover;box-shadow:var(--shadow-toast);will-change:transform`;
      box.appendChild(el);
      bodies.push({
        el,
        x: clientX - r.left - size / 2,
        y: clientY - r.top - size / 2,
        vx: (Math.random() - 0.5) * 240,
        vy: -380,
        rot: 0,
        spin: (Math.random() < 0.5 ? -1 : 1) * (120 + Math.random() * 100),
        born: performance.now(),
        hit: 0,
      });
      if (!raf) {
        prev = 0;
        raf = requestAnimationFrame(tick);
      }
    };

    const tick = (now: number) => {
      const dt = prev ? Math.min(0.033, (now - prev) / 1000) : 0.016;
      prev = now;
      const rr = root.getBoundingClientRect();
      const ground = floor(rr);
      for (let i = bodies.length - 1; i >= 0; i--) {
        const b = bodies[i];
        const size = b.el.width;
        b.vy += GRAVITY * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.rot += b.spin * dt;
        // one impact: the dots give and it bounces off; after that it ignores
        // the wordmark and falls through, out of the page
        if (!b.hit && b.y + size >= ground) {
          b.y = ground - size;
          b.hit = now;
          logo.current?.dent(rr.left + b.x + size / 2, rr.top + ground);
          b.vy = -Math.abs(b.vy) * 0.35;
          b.spin *= 0.5;
        }
        // elastic in, over 0.6s; out over the last 300ms of a second's fall
        const age = (now - b.born) / 600;
        const grow = age >= 1 ? 1 : Math.pow(2, -10 * age) * Math.sin((age * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
        const gone = b.hit ? Math.min(1, Math.max(0, (now - b.hit - 700) / 300)) : 0;
        b.el.style.transform = `translate3d(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px, 0) rotate(${b.rot.toFixed(1)}deg) scale(${Math.max(0, grow).toFixed(3)})`;
        b.el.style.opacity = String(1 - gone);
        if (gone >= 1 || rr.top + b.y > window.innerHeight || b.y > rr.height) {
          b.el.remove();
          bodies.splice(i, 1);
        }
      }
      raf = bodies.length ? requestAnimationFrame(tick) : 0;
    };

    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const now = performance.now();
      if (lastSpawn) travelled += Math.hypot(e.clientX - lastX, e.clientY - lastY);
      lastX = e.clientX;
      lastY = e.clientY;
      if (!lastSpawn) lastSpawn = now;
      if (travelled > Math.max(160, window.innerWidth * 0.11) && now - lastSpawn > 160) {
        travelled = 0;
        lastSpawn = now;
        spawn(e.clientX, e.clientY);
      }
    };
    const tap = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      if ((e.target as Element).closest("a, button")) return;
      spawn(e.clientX, e.clientY);
    };
    if (fine) area.addEventListener("pointermove", move);
    area.addEventListener("pointerup", tap);
    return () => {
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerup", tap);
      cancelAnimationFrame(raf);
      bodies.forEach((b) => b.el.remove());
    };
  }, [wrap, stage, layer, logo]);
}
