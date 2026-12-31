"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChapterName } from "./Chapter";
import { Em } from "./pieces";
import { src } from "./sample";

/**
 * 02 · Por qué: lo que le pasa a cualquier colección, y la respuesta, en el
 * centro de un sistema de discos en órbita.
 *
 * Tres anillos concéntricos: el de dentro, pequeño y tenue, está lejos; el de
 * fuera, grande, está cerca y se sale de la ventana. En cada uno los discos
 * van repartidos por igual, y cada anillo gira a su velocidad, así que nunca
 * se amontonan ni se ponen en fila. Los mueven una deriva constante y el
 * scroll, al que siguen con retraso; al bajar, además, los anillos se juntan.
 *
 * Solo transform, escrito en cada nodo por fotograma (sin render de React) y
 * solo mientras se ve. Con el movimiento reducido: un fotograma quieto y las
 * dos frases seguidas.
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
  "fleetwood-mac-rumours-526351",
  "rosalia-el-mal-querer-12746598",
  "estopa-estopa-9267144",
  "elton-john-diamonds-13731060",
  "billie-eilish-happier-than-ever-19673725",
  "various-guardians-of-the-galaxy-awesome-mix-vol-2-28363360",
  "ariana-grande-thank-u-next-14567209",
  "cypress-hill-beats-from-the-bong-12874546",
  "john-williams-star-wars-the-last-jedi-original-motion-picture-soundtrack-11713857",
  "hans-zimmer-live-26069311",
  "vanilla-ice-to-the-extreme-2720530",
  "various-guardians-of-the-galaxy-awesome-mix-vol-1-6149924",
  "billie-eilish-when-we-all-fall-asleep-where-do-we-go-14405981",
  "elvis-presley-hits-in-red-10634709",
  "various-pulp-fiction-music-from-the-motion-picture-376354",
  "maurice-jarre-original-soundtrack-recording-lawrence-of-arabia-18754147",
  "led-zeppelin-led-zeppelin-iv-1015465",
  "bad-bunny-debi-tirar-mas-fotos-35474179",
];

/** `r` y `size`, sobre media diagonal de la ventana; `speed`, vueltas relativas.
 *  Entre anillo y anillo cabe la diagonal de sus discos: nunca se tocan. */
const RINGS = [
  { count: 7, r: 0.375, size: 0.085, speed: 1, light: 0.5 },
  { count: 9, r: 0.575, size: 0.13, speed: 0.72, light: 0.78 },
  { count: 12, r: 0.84, size: 0.185, speed: 0.5, light: 1 },
];
/** cada disco, en su anillo: un pelo fuera de sitio, para que no parezca un reloj */
const ORBITS = RINGS.flatMap((ring, k) =>
  Array.from({ length: ring.count }, (_, i) => ({
    ...ring,
    ring: k,
    angle: ((i + Math.sin(i * 2.4 + k) * 0.14) / ring.count) * Math.PI * 2 + k * 0.9,
    r: ring.r * (1 + Math.sin(i * 1.7 + k * 2) * 0.02),
  })),
);

/** dónde está un disco: `turn`, lo girado; `spread`, lo abiertos que van los anillos */
function place(o: (typeof ORBITS)[number], turn: number, spread: number, W: number, H: number) {
  const R = Math.hypot(W, H) / 2;
  const phone = W < 768;
  const a = o.angle + turn * o.speed;
  const r = o.r * R * spread * (phone ? 1.16 : 1);
  const size = o.size * R * (phone ? 1.2 : 1);
  return `translate3d(${(Math.cos(a) * r).toFixed(1)}px, ${(Math.sin(a) * r).toFixed(1)}px, 0) scale(${(size / 200).toFixed(4)}) translate(-50%, -50%)`;
}

export default function Islands() {
  const section = useRef<HTMLElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const pieces = useRef<(HTMLSpanElement | null)[]>([]);
  const [arrived, setArrived] = useState(false);
  const [answered, setAnswered] = useState(false);

  useEffect(() => {
    const el = section.current;
    const box = pin.current;
    if (!el || !box) return;
    const draw = (turn: number, spread: number) => {
      const W = box.clientWidth;
      const H = box.clientHeight;
      pieces.current.forEach((node, t) => {
        if (node) node.style.transform = place(ORBITS[t], turn, spread, W, H);
      });
    };

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const redraw = () => draw(0, 1);
      const first = requestAnimationFrame(() => setArrived(true));
      redraw();
      window.addEventListener("resize", redraw);
      return () => {
        cancelAnimationFrame(first);
        window.removeEventListener("resize", redraw);
      };
    }

    let raf = 0;
    let prev = 0;
    let drift = 0;
    /** lo recorrido: de -1 (asoma) a 0 (se fija) y a 1 (se suelta) */
    let at = -1;
    // React solo se entera de los dos umbrales, y al cruzarlos
    let wasArrived = false;
    let wasAnswered = false;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 0;
      prev = now;
      const vh = window.innerHeight;
      const r = el.getBoundingClientRect();
      const progress = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - box.clientHeight)));
      const to = r.top > 0 ? -Math.min(1, r.top / vh) : progress;
      drift += 0.05 * dt;
      at += (to - at) * Math.min(1, dt * 3.2);
      draw(at * 1.5 + drift, 1.12 - at * 0.12);
      if (!wasArrived && r.top < vh * 0.8) {
        wasArrived = true;
        setArrived(true);
      }
      if (wasAnswered !== progress >= 0.42) {
        wasAnswered = !wasAnswered;
        setAnswered(wasAnswered);
      }
    };
    const io = new IntersectionObserver(
      ([entry]) => {
        cancelAnimationFrame(raf);
        raf = 0;
        prev = 0;
        if (entry.isIntersecting) raf = requestAnimationFrame(tick);
      },
      { rootMargin: "10% 0px" },
    );
    io.observe(el);
    draw(-1.5, 1.24);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <section ref={section} aria-labelledby="por-que" className="relative motion-safe:h-[200svh]">
      <div ref={pin} className="isl">
        <div className="land-pad absolute inset-x-0 top-[var(--land-head)] z-10 mix-blend-difference">
          <ChapterName id="por-que" n="02" name="Por qué" />
        </div>

        <div aria-hidden className="absolute inset-0 isolate">
          {SLEEVES.map((c, t) => (
            <span
              key={c}
              ref={(n) => {
                pieces.current[t] = n;
              }}
              className="isl-piece"
              data-in={arrived || undefined}
              style={{ "--i": t, "--light": ORBITS[t].light, zIndex: ORBITS[t].ring } as React.CSSProperties}
            >
              <Image src={src(c)} alt="" width={200} height={200} sizes="200px" />
            </span>
          ))}
        </div>

        {/* las dos frases ocupan el mismo sitio, para que nada se mueva al cambiar */}
        <div className="isl-text land-pad">
          <p className={`isl-say text-land-ask ${answered ? "isl-gone" : ""}`}>
            Tus mejores discos no los ve <Em>nadie</Em>.
          </p>
          <div className={`isl-say ${answered ? "" : "isl-later"}`}>
            <p className="text-land-ask">
              Enséñaselos a quien los va a <Em>entender</Em>.
            </p>
            <p className="mx-auto mt-4 max-w-[19rem] text-body text-[var(--land-muted)] [text-wrap:balance]">En Rackr ves quién tiene tus mismos discos, y qué más guarda.</p>
          </div>
        </div>
      </div>
    </section>
  );
}
