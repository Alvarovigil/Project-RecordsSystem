"use client";

import { type RefObject, useCallback, useEffect, useRef, useState } from "react";

/**
 * El motor de los cuatro pasos.
 *
 * Una sola cuenta para las dos maneras de pasarlos: `x`, de 0 a 3. Con sitio,
 * la escena se queda fija y `x` sale del scroll de la página, que nunca se
 * secuestra; en un teléfono, de la fila que se pasa con el dedo.
 *
 * Cada paso se construye al llegar (`--b`, de 0 a 1, con su reloj) y el disco
 * del hilo viaja entre los huecos que cada dibujo marca con `data-slot`
 * («1a» el primero del paso 1, «1b» donde acaba). Se escribe directo en los
 * nodos: React solo sabe en qué paso se está y si se está quieto en él.
 *
 * Con el movimiento reducido no arranca: `--b` vale 1 en el CSS, los pasos van
 * uno debajo de otro y cada hueco final trae su portada.
 */
export const PINNED = "(min-width: 1024px) and (min-height: 700px) and (prefers-reduced-motion: no-preference)";
const REDUCED = "(prefers-reduced-motion: reduce)";

/** en partes de pantalla: lo que se para en cada paso y lo que cuesta pasar al siguiente */
const HOLD = 0.35;
const SLIDE = 0.6;

/** segundos que tarda en construirse cada paso, y cuándo va el disco de un hueco a otro */
const BUILD = [2.6, 1.9, 2.4, 1.1];
const MOVE: ([number, number] | null)[] = [[0.52, 0.8], [0.3, 0.7], [0.4, 0.72], null];
/** en el primero, el disco no se ve hasta que se lee su código */
const APPEARS = 0.52;

const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

type Spot = { x: number; y: number; w: number };

export default function useSteps(
  refs: {
    section: RefObject<HTMLElement | null>;
    pin: RefObject<HTMLElement | null>;
    view: RefObject<HTMLElement | null>;
    track: RefObject<HTMLElement | null>;
    disc: RefObject<HTMLElement | null>;
    bar: RefObject<HTMLElement | null>;
  },
  count: number,
) {
  const { section, pin, view, track, disc, bar } = refs;
  const [active, setActive] = useState(0);
  /** el paso en el que se está parado, o -1 mientras se pasa */
  const [still, setStill] = useState(-1);
  const finish = useRef<(k: number) => void>(() => {});
  const jump = useRef<(k: number) => void>(() => {});

  useEffect(() => {
    const el = section.current;
    const box = pin.current;
    const row = view.current;
    const line = track.current;
    const sleeve = disc.current;
    if (!el || !box || !row || !line || !sleeve) return;
    const panels = Array.from(line.querySelectorAll<HTMLElement>("[data-step]"));
    const pinned = window.matchMedia(PINNED);
    const reduced = window.matchMedia(REDUCED);

    let stride = 1;
    /** hasta dónde corre la fila: el último paso acaba pegado al borde, sin hueco detrás */
    let end = 0;
    /** dónde se para la fila en cada paso, cuando se pasa con el dedo */
    let stops = panels.map(() => 0);
    let spots: Record<string, Spot> = {};
    let x = 0;
    let known = false;
    let raf = 0;
    let prev = 0;
    const built = panels.map(() => 0);
    let wasActive = -1;
    let wasStill = -2;

    const measure = () => {
      stride = panels.length > 1 ? panels[1].offsetLeft - panels[0].offsetLeft : 1;
      end = Math.max(0, line.offsetWidth - row.clientWidth);
      stops = panels.map((p) => clamp(p.offsetLeft - (row.clientWidth - p.offsetWidth) / 2, 0, end));
      const o = line.getBoundingClientRect();
      spots = {};
      line.querySelectorAll<HTMLElement>("[data-slot]").forEach((s) => {
        const r = s.getBoundingClientRect();
        spots[s.dataset.slot!] = { x: r.left - o.left, y: r.top - o.top, w: r.width };
      });
    };

    const target = () => {
      if (!pinned.matches) {
        const at = row.scrollLeft;
        const k = stops.findLastIndex((s) => at >= s - 1);
        if (k < 0) return 0;
        if (k === count - 1) return k;
        return k + clamp((at - stops[k]) / Math.max(1, stops[k + 1] - stops[k]));
      }
      const vh = box.clientHeight;
      let at = -el.getBoundingClientRect().top / vh;
      for (let k = 0; k < count - 1; k++) {
        if (at <= HOLD) return k;
        at -= HOLD;
        if (at < SLIDE) return k + ease(at / SLIDE);
        at -= SLIDE;
      }
      return count - 1;
    };

    /** dónde está el disco dentro de un paso, según lo construido */
    const within = (k: number): Spot | undefined => {
      const a = spots[`${k}a`];
      const b = spots[`${k}b`];
      const move = MOVE[k];
      if (!b || !move) return a;
      const t = ease(clamp((built[k] - move[0]) / (move[1] - move[0])));
      return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) - Math.sin(Math.PI * t) * 18, w: mix(a.w, b.w, t) };
    };

    const draw = () => {
      const k = Math.min(count - 1, Math.floor(x + 1e-4));
      const t = clamp(x - k);
      if (pinned.matches) {
        const left = mix(Math.min(k * stride, end), Math.min((k + 1) * stride, end), t);
        line.style.transform = `translate3d(${(-left).toFixed(1)}px,0,0)`;
      }
      panels.forEach((p, i) => {
        p.style.setProperty("--b", built[i].toFixed(3));
        p.style.setProperty("--near", clamp(1 - Math.abs(x - i)).toFixed(3));
        p.toggleAttribute("data-early", built[i] < (MOVE[i]?.[0] ?? 0));
      });
      bar.current?.style.setProperty("--x", x.toFixed(3));

      const from = within(k);
      const to = t > 0.001 ? within(k + 1) : from;
      if (!from || !to) return;
      const e = ease(t);
      const lift = Math.sin(Math.PI * e);
      const w = mix(from.w, to.w, e) * (1 + lift * 0.08);
      sleeve.style.transform = `translate3d(${mix(from.x, to.x, e).toFixed(1)}px,${(mix(from.y, to.y, e) - lift * 14).toFixed(1)}px,0) scale(${(w / sleeve.offsetWidth).toFixed(4)}) rotate(${(lift * -5).toFixed(2)}deg)`;
      // quieto y ya construido, lo que se ve es el del dibujo, que se puede tocar
      const resting = t < 0.004 && built[k] >= (MOVE[k]?.[1] ?? 0);
      const hidden = resting || (k === 0 && built[0] < APPEARS && t < 0.004);
      sleeve.style.opacity = hidden ? "0" : "1";
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 0;
      prev = now;
      const goal = target();
      if (!known || !pinned.matches) x = goal;
      else x = Math.abs(goal - x) < 0.0005 ? goal : x + (goal - x) * (1 - Math.exp(-dt * 14));
      known = true;

      const r = row.getBoundingClientRect();
      const seen = r.top < window.innerHeight * 0.6 && r.bottom > window.innerHeight * 0.2;
      for (let k = 0; k < count; k++) {
        // se construye al llegar, se queda hecho al pasar y se deshace al volver atrás
        const up = seen && x > k - 0.12;
        const down = x < k - 0.55;
        if (up) built[k] = Math.min(1, built[k] + dt / BUILD[k]);
        else if (down) built[k] = Math.max(0, built[k] - dt / 0.35);
      }
      draw();

      const near = Math.round(x);
      if (near !== wasActive) setActive((wasActive = near));
      const rest = Math.abs(x - near) < 0.05 ? near : -1;
      if (rest !== wasStill) setStill((wasStill = rest));
    };

    let io: IntersectionObserver | null = null;
    const ro = new ResizeObserver(() => {
      measure();
      draw();
    });

    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      io?.disconnect();
      ro.disconnect();
    };
    const start = () => {
      stop();
      line.style.transform = "";
      if (reduced.matches) {
        panels.forEach((p) => {
          p.style.removeProperty("--b");
          p.style.removeProperty("--near");
          p.removeAttribute("data-early");
        });
        sleeve.style.opacity = "0";
        setStill(-2);
        return;
      }
      if (pinned.matches) row.scrollLeft = 0;
      known = false;
      measure();
      x = target();
      draw();
      ro.observe(line);
      ro.observe(box);
      panels.forEach((p) => ro.observe(p));
      io = new IntersectionObserver(([en]) => {
        if (en.isIntersecting && !raf) {
          prev = 0;
          raf = requestAnimationFrame(tick);
        } else if (!en.isIntersecting) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      }, { rootMargin: "20% 0px" });
      io.observe(el);
    };

    finish.current = (k) => {
      built[k] = 1;
    };
    jump.current = (k) => {
      const behavior: ScrollBehavior = reduced.matches ? "auto" : "smooth";
      if (reduced.matches) panels[k].scrollIntoView({ block: "start" });
      else if (pinned.matches) {
        const top = el.getBoundingClientRect().top + window.scrollY;
        const at = k * (HOLD + SLIDE) + HOLD * 0.5;
        window.scrollTo({ top: top + at * box.clientHeight, behavior });
      } else row.scrollTo({ left: stops[k], behavior });
    };

    start();
    pinned.addEventListener("change", start);
    reduced.addEventListener("change", start);
    return () => {
      stop();
      pinned.removeEventListener("change", start);
      reduced.removeEventListener("change", start);
    };
  }, [section, pin, view, track, disc, bar, count]);

  return {
    active,
    still,
    finish: useCallback((k: number) => finish.current(k), []),
    jump: useCallback((k: number) => jump.current(k), []),
  };
}
