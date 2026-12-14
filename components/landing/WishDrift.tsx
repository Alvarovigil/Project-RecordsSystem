"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { EASE, src } from "./Device";
import { RevealLines } from "./Reveal";
import { GotItToast } from "./Screens";

/**
 * R4 · Proyecta: the wishlist as a galaxy of sleeves (108's Mockup Gem drift).
 *
 * The section pins for one screen (100svh) and gives 78vh of travel after it.
 * Every sleeve runs 108's MockupDrift path: born near the middle, small and
 * tilted, it spirals out to the edges growing and straightening, and comes
 * back in. Two motors move them all: a slow constant drift, and the scroll,
 * which a spring follows — so the page pushes the galaxy, and when it stops
 * the galaxy keeps turning.
 *
 * Transforms only, written straight to the nodes each frame (no React render
 * per frame), and only while the pin is on screen. Under reduced motion: one
 * still frame, no pin, the toast already there.
 */
const SLEEVES = [
  "hans-zimmer-dune-part-two-original-motion-picture-soundtrack-29970571",
  "billie-eilish-hit-me-hard-and-soft-34773263",
  "rosalia-motomami-23206178",
  "dire-straits-brothers-in-arms-2462721",
  "rosalia-lux-35578378",
  "cypress-hill-black-sunday-12387973",
  "eagles-hotel-california-1571555",
  "tame-impala-currents-7252111",
  "gorillaz-demon-days-36145336",
  "etta-james-at-last-5466884",
  "noga-erez-the-vandalist-31803860",
  "fleetwood-mac-rumours-526351",
  "rosalia-el-mal-querer-12746598",
  "estopa-estopa-9267144",
  "elton-john-diamonds-13731060",
  "various-pulp-fiction-music-from-the-motion-picture-376354",
  "maurice-jarre-original-soundtrack-recording-lawrence-of-arabia-18754147",
  "led-zeppelin-led-zeppelin-iv-1015465",
  "ariana-grande-thank-u-next-14567209",
  "billie-eilish-happier-than-ever-19673725",
  "various-guardians-of-the-galaxy-awesome-mix-vol-2-28363360",
  "cypress-hill-beats-from-the-bong-12874546",
  "john-williams-star-wars-the-last-jedi-original-motion-picture-soundtrack-11713857",
  "bad-bunny-debi-tirar-mas-fotos-35474179",
];

const frac = (n: number) => n - Math.floor(n);

/** each sleeve's fixed place in the galaxy, from its index (108's constants) */
function seed(t: number, c: number) {
  const l = c / 2;
  const ring = Math.floor(t / l);
  const k = t % l;
  return {
    phase: frac(k * 0.43 + ring * 0.5),
    angle: (k / l) * Math.PI * 2 + ring * 0.6,
    near: 0.6 + (t % 3) * 0.12,
    tilt: (t % 2 ? -1 : 1) * (2 + (t % 4)),
  };
}

/** where a sleeve is, given the two motors */
function place(s: ReturnType<typeof seed>, h: number, g: number, W: number, H: number) {
  const o = frac(s.phase + h + g);
  const e = Math.abs(2 * o - 1);
  const r = s.near + (1.4 - s.near) * Math.pow(e, 2.2);
  const a = s.angle + (o - 0.5) * Math.PI * 1.15;
  const x = Math.cos(a) * r * (W / 2) * (W < 768 ? 1.3 : 1);
  const y = Math.sin(a) * r * (H / 2);
  const scale = 0.72 + 0.4 * Math.min(1, (r - s.near) / 0.8);
  return {
    transform: `translate3d(calc(-50% + ${x.toFixed(1)}px), calc(-50% + ${y.toFixed(1)}px), 0) rotate(${(s.tilt * (1 - e)).toFixed(2)}deg) scale(${scale.toFixed(3)})`,
    z: String(Math.round(scale * 10)),
  };
}

export default function WishDrift() {
  const section = useRef<HTMLElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const pieces = useRef<(HTMLSpanElement | null)[]>([]);
  const fade = useRef<HTMLDivElement>(null);
  const [arrived, setArrived] = useState(false);
  const [got, setGot] = useState(false);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const el = section.current;
    const box = pin.current;
    if (!el || !box) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const count = () => (window.innerWidth < 768 ? 12 : 24);
    const draw = (h: number, g: number) => {
      const c = count();
      const W = box.clientWidth;
      const H = box.clientHeight;
      pieces.current.forEach((node, t) => {
        if (!node || t >= c) return;
        const p = place(seed(t, c), h, g, W, H);
        node.style.transform = p.transform;
        node.style.zIndex = p.z;
      });
    };

    if (reduced) {
      setStill(true);
      setArrived(true);
      setGot(true);
      draw(0, 0);
      const redraw = () => draw(0, 0);
      window.addEventListener("resize", redraw);
      return () => window.removeEventListener("resize", redraw);
    }

    let raf = 0;
    let prev = 0;
    let g = 0;
    let h = -0.25;
    // React hears about the two thresholds only when they are crossed
    let wasArrived = false;
    let wasGot = false;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 0;
      prev = now;
      const vh = window.innerHeight;
      const r = el.getBoundingClientRect();
      // entering: -0.25 → 0; pinned: the progress through the travel, × 0.65
      const travel = Math.max(1, r.height - box.clientHeight);
      const progress = Math.min(1, Math.max(0, -r.top / travel));
      const m = r.top > 0 ? -0.25 * Math.min(1, r.top / vh) : progress * 0.65;
      g += 0.006 * dt;
      h += (m - h) * Math.min(1, dt * 3.2);
      draw(h, g);
      if (!wasArrived && r.top < vh * 0.8) {
        wasArrived = true;
        setArrived(true);
      }
      if (wasGot !== progress >= 0.55) {
        wasGot = !wasGot;
        setGot(wasGot);
      }
      if (fade.current) {
        const f = Math.min(1, Math.max(0, (-r.top - vh * 0.5) / (vh * 0.26)));
        fade.current.style.opacity = f.toFixed(3);
      }
    };
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (!raf) {
            prev = 0;
            raf = requestAnimationFrame(tick);
          }
        } else {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      },
      { rootMargin: "10% 0px" },
    );
    io.observe(el);
    draw(h, g);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <section
      ref={section}
      id="proyecta"
      aria-labelledby="proyecta-title"
      className="relative scroll-mt-0 motion-safe:after:block motion-safe:after:h-[78vh] motion-safe:after:content-['']"
    >
      <div ref={pin} className="relative h-[100svh] overflow-hidden motion-safe:sticky motion-safe:top-0">
        <div aria-hidden className="absolute inset-0 isolate z-0">
          {SLEEVES.map((c, t) => (
            <span
              key={c}
              ref={(n) => {
                pieces.current[t] = n;
              }}
              style={{ transitionDelay: arrived && !still ? `${t * 40}ms` : "0ms" }}
              className={`absolute left-1/2 top-1/2 w-[var(--drift-piece)] will-change-transform transition-opacity duration-[1200ms] ease-out max-md:[&:nth-child(n+13)]:hidden ${
                arrived ? "opacity-100" : "opacity-0"
              }`}
            >
              <Image
                src={src(c)}
                alt=""
                width={200}
                height={200}
                sizes="(min-width: 768px) 200px, 112px"
                loading="lazy"
                className="aspect-square w-full rounded-sleeve object-cover shadow-popover"
              />
            </span>
          ))}
        </div>

        <div className="land-pad relative z-20 flex h-full flex-col items-center justify-center text-center">
          {/* the words and buttons over the galaxy, on a soft veil of dark, so a
              sleeve drifting behind never takes a letter */}
          <span
            aria-hidden
            className="absolute left-1/2 top-1/2 -z-10 h-[72%] w-[min(1180px,140%)] -translate-x-1/2 -translate-y-1/2 bg-[radial-gradient(closest-side,rgb(var(--ink-rgb)/0.94)_55%,transparent)]"
          />
          <RevealLines
            id="proyecta-title"
            className="text-land-h2"
            lines={[
              { text: "Los que quieres, a mano." },
              { text: "Tu lista de deseos va contigo, también a la tienda.", className: "text-[var(--land-muted)]" },
            ]}
          />
          <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
            <Link
              href="/entrar"
              className="pressable inline-flex h-12 select-none items-center rounded-full bg-paper px-5 text-body font-medium text-ink transition-colors hover:bg-paper/85"
            >
              Entrar gratis
            </Link>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent("rackr:about"))}
              className="pressable inline-flex h-12 items-center rounded-full bg-surface-pill px-5 text-body text-paper transition-colors duration-base ease-out hover:bg-paper hover:text-ink"
            >
              Sobre el proyecto
            </button>
          </div>
          {/* a wish, crossing over to the collection; held in its own room so nothing moves */}
          <div className="mt-8 flex h-11 items-center justify-center">
            <AnimatePresence>
              {got && (
                <motion.div
                  initial={still ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  transition={{ duration: 0.5, ease: EASE }}
                  aria-hidden
                >
                  <GotItToast />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* the galaxy goes out under black before the next sheet arrives */}
        <div
          ref={fade}
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-[45%] bg-gradient-to-t from-ink to-transparent opacity-0 motion-reduce:hidden"
        />
      </div>
    </section>
  );
}
