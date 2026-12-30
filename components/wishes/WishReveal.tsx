"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Avatar from "@/components/ui/Avatar";
import InlineScript from "@/components/ui/InlineScript";
import { PHONE_MAX } from "@/lib/platform";
import { SITE_NAME } from "@/lib/site";
import type { SharedWishes } from "@/lib/wish-link";
import { flight, nameSize, poses, seenKey, type Pose, revealScript } from "@/lib/wish-reveal";
import { PLAIN, sleeveOf } from "./sleeve";

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** lo que se deja leer cada cosa, y lo que se espera como mucho a lo que no ha llegado */
const LOGO_READ = 100;
const NAME_READ = 760;
const COVERS_WAIT = 1500;
const SHELF_WAIT = 2400;
/** entre una funda y la siguiente */
const STAGGER = 36;
const GIVE_UP = 10_000;

const OUT = "cubic-bezier(0.16, 1, 0.3, 1)";
const SMOOTH = "cubic-bezier(0.32, 0.72, 0, 1)";
const IN_OUT = "cubic-bezier(0.65, 0, 0.35, 1)";

type Props = {
  code: string;
  wishes: SharedWishes;
  /** en qué disco se abre la estantería: el montón se despliega alrededor de él */
  at: number;
  /** lo de debajo ya se puede enseñar */
  ready: boolean;
};

/**
 * La presentación de una lista de deseos: de quién es, antes de verla.
 *
 * El logo llena la pantalla; las fundas de la lista suben y lo llevan a su
 * sitio; el montón se abre como se abre la estantería y descubre a su dueño; y
 * cuando la estantería de verdad está pintada debajo, toma el relevo mientras
 * la foto y el nombre van a la cabecera.
 *
 * El logo entra solo con CSS, así que se mueve desde el primer pintado aunque
 * el resto de la página se esté cargando. Todo son transformaciones y
 * opacidades: nada se para mientras arranca el 3D.
 *
 * La capa llega en el HTML apagada. La enciende el guion de abajo, así que sin
 * JavaScript, o si ya se ha visto en esta pestaña, no llega a salir. Si la
 * página no arranca, el mismo guion la quita.
 */
export default function WishReveal({ code, wishes, at, ready }: Props) {
  const [done, setDone] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const mine = useRef(false);
  const isReady = useRef(ready);
  useEffect(() => {
    isReady.current = ready;
  }, [ready]);

  useBeforePaint(() => {
    const html = document.documentElement;
    const el = root.current;
    if (!el) return;
    if (!mine.current && html.dataset.wishReveal !== "on") {
      // sin el guion: se ha llegado navegando por la app, o ya se ha visto
      let seen = true;
      try {
        seen = Boolean(sessionStorage.getItem(seenKey(code)));
        sessionStorage.setItem(seenKey(code), "1");
      } catch {}
      if (seen) return setDone(true);
    }
    mine.current = true;
    html.dataset.wishReveal = "on";
    clearTimeout((window as { wishReveal?: number }).wishReveal);

    let alive = true;
    const end = (ms: number) => {
      if (!alive) return;
      alive = false;
      // la cabecera de verdad ya está debajo: lo de encima se va
      html.dataset.wishReveal = "out";
      const gone = () => {
        delete html.dataset.wishReveal;
        setDone(true);
      };
      const fade = el.animate({ opacity: 0 }, { duration: ms, easing: "ease-out", fill: "forwards" });
      fade.onfinish = gone;
      setTimeout(gone, ms + 200);
    };
    let giveUp: ReturnType<typeof setTimeout>;
    const started = () => {
      giveUp = setTimeout(() => end(240), GIVE_UP);
    };
    play(el, () => alive, () => isReady.current, started).then(
      () => end(140),
      () => end(240),
    );

    const skip = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.metaKey || e.ctrlKey || e.altKey || e.key === "Shift") return;
        // Escape e Intro son de la presentación, no del disco que hay debajo
        if (e.key !== "Tab") {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      }
      if (alive) end(240);
    };
    el.addEventListener("click", skip);
    window.addEventListener("keydown", skip, { capture: true });
    const off = () => window.removeEventListener("keydown", skip, { capture: true });
    return () => {
      alive = false;
      clearTimeout(giveUp);
      off();
      el.removeEventListener("click", skip);
      for (const a of el.getAnimations({ subtree: true })) if (!(a instanceof CSSAnimation)) a.cancel();
      delete html.dataset.wishReveal;
    };
    // una vez, al llegar
  }, []);

  if (done) return null;
  const { name, avatar, records } = wishes;
  return (
    <>
      <InlineScript code={revealScript(code)} />
      <div ref={root} aria-hidden className="wish-reveal fixed inset-0 z-[80] touch-none select-none overflow-hidden text-paper">
        <div data-part="ground" className="absolute inset-0 bg-ink" />

        <div className="absolute inset-x-0 top-[12dvh] flex flex-col items-center px-[var(--gutter)] text-center md:top-[13dvh]">
          <div data-part="avatar" className="flex opacity-0">
            <Avatar name={name} src={avatar} size="xl" />
          </div>
          <div className="mt-4 max-w-full overflow-hidden pb-[0.12em] md:mt-5">
            <span
              data-part="name"
              className="block w-fit max-w-[62rem] text-balance font-medium opacity-0 [overflow-wrap:anywhere]"
              style={{ fontSize: nameSize(name), lineHeight: 1.08, letterSpacing: "-0.02em" }}
            >
              {name}
            </span>
          </div>
          <span data-part="sub" className="mt-1 block text-heading text-content-secondary opacity-0 md:text-title">
            Lista de deseos
          </span>
        </div>

        <div className="wish-pile absolute inset-0">
          {poses(records.length, at).map(({ k, i }) => (
            <div key={k} data-k={k} className="wish-sleeve absolute left-1/2 top-1/2 bg-surface opacity-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={sleeveOf(records[i])} alt="" decoding="async" className="h-full w-full object-cover" />
              {/* el canto del que queda en medio, que de lado no sería nada */}
              {k === 0 && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={sleeveOf(records[i])} alt="" className="wish-spine absolute left-0 top-0 h-full object-cover object-left" />
              )}
              <div data-part="shade" className="absolute inset-0 bg-ink opacity-0" />
            </div>
          ))}
        </div>

        {/* la barra de abajo del teléfono, para que el logo se lea sobre las fundas */}
        <div
          data-part="bar"
          className="absolute inset-x-0 bottom-0 bg-ink/92 opacity-0 md:hidden"
          style={{ height: "var(--tabbar-h)" }}
        />
        <div className="absolute inset-0 flex items-center justify-center">
          <div data-part="logo" className="wish-logo overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.svg" alt={SITE_NAME} width={984} height={249} className="block h-auto w-full" />
          </div>
        </div>
      </div>
    </>
  );
}

const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, Math.max(0, ms)));

/** la que se ve: con sesión, la cabecera está dos veces y una siempre escondida */
const place = (what: string) =>
  [...document.querySelectorAll<HTMLElement>(`[data-wish="${what}"]`)].find((e) => e.getClientRects().length > 0) ?? null;

async function play(el: HTMLElement, alive: () => boolean, ready: () => boolean, started: () => void) {
  const part = (p: string) => el.querySelector<HTMLElement>(`[data-part="${p}"]`)!;
  const run = (node: Element, to: Keyframe[], duration: number, easing: string, delay = 0) =>
    node.animate(to, { duration, easing, delay, fill: "both" });
  const go = (stage: () => void) => {
    if (!alive()) throw new Error("fin");
    stage();
  };
  const until = async (ok: () => boolean, most: number) => {
    for (const t = performance.now(); alive() && !ok() && performance.now() - t < most; ) await wait(40);
  };

  // en una pestaña de fondo no se gasta: empieza cuando se mira
  const rise = part("logo").firstElementChild!.getAnimations()[0];
  if (document.hidden) {
    await new Promise<void>((ok) => {
      const seen = () => {
        if (document.hidden) return;
        document.removeEventListener("visibilitychange", seen);
        ok();
      };
      document.addEventListener("visibilitychange", seen);
    });
    if (rise) rise.currentTime = 0;
  }

  started();

  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const phone = window.innerWidth <= PHONE_MAX;
  const sleeves = [...el.querySelectorAll<HTMLElement>("[data-k]")].filter((s) => s.offsetWidth > 0);
  const covers = Promise.all(
    sleeves.map((s) => {
      const img = s.querySelector("img")!;
      return img.decode().catch(() => {
        img.src = PLAIN;
      });
    }),
  );
  await rise?.finished.catch(() => {});
  await Promise.all([wait(LOGO_READ), Promise.race([covers, wait(COVERS_WAIT)])]);

  if (still) {
    go(() => {
      run(part("logo"), [{ opacity: 1 }, { opacity: 0 }], 300, "ease-out");
      for (const p of ["avatar", "name", "sub"]) run(part(p), [{ opacity: 0 }, { opacity: 1 }], 400, "ease-out", 200);
    });
    await wait(600 + NAME_READ);
    await until(ready, SHELF_WAIT);
    // el resto es fundir la capa entera
    throw new Error("fin");
  }

  /* ---- las fundas llegan y se llevan el logo a su sitio ---- */
  const W = window.innerWidth;
  const H = window.innerHeight;
  const rest = place("logo")?.getBoundingClientRect() ?? { left: W / 2 - 50, top: 40, width: 100, height: 25 };
  // las fundas entran por el lado contrario a donde la marca se queda: la empujan
  const from = rest.top > H / 2 ? -1 : 1;
  const last = sleeves.length - 1;
  // en el teléfono la estantería empieza muy arriba: hasta que el nombre se va, espera más abajo
  const room = phone ? Math.max(H * 0.13, part("sub").getBoundingClientRect().bottom + 24 - topOf(W, H)) : 0;
  // de fuera a dentro: la última en llegar, encima de todas, es la del centro
  const order = [...sleeves].sort((a, b) => Math.abs(+b.dataset.k!) - Math.abs(+a.dataset.k!));
  const size = sleeves[0].offsetWidth;
  const piled = (n: number) => `translate3d(0, 0, ${(n - last) * 2}px)`;
  go(() => {
    const logo = part("logo");
    run(logo, [{ transform: "none" }, { transform: flight(logo.getBoundingClientRect(), rest) }], 900, SMOOTH);
    order.forEach((s, n) => {
      // sin animar: una opacidad animada aplana lo que lleva dentro, y el canto dejaría de verse
      s.style.opacity = "1";
      run(
        s,
        [
          { transform: `translate3d(0, ${from * (H / 2 + size * 0.6)}px, ${(n - last) * 2}px)` },
          { transform: piled(n) },
        ],
        760,
        OUT,
        n * STAGGER,
      );
    });
  });
  await wait(last * STAGGER + 400);

  /* ---- el montón se abre como la estantería, y detrás está de quién es ---- */
  go(() => {
    order.forEach((s, n) => {
      const pose = open(+s.dataset.k!, phone, W, H, size);
      // al fundirse el montón se aplana, y ahí manda este orden: en el teléfono
      // tapan las de abajo, y en el escritorio las del centro
      s.style.zIndex = String(10 - (phone ? +s.dataset.k! : Math.abs(+s.dataset.k!)));
      run(s, [{ transform: piled(n) }, { transform: pose.transform }], 1000, IN_OUT);
      run(s.querySelector('[data-part="shade"]')!, [{ opacity: 0 }, { opacity: pose.shade }], 1000, IN_OUT);
    });
    run(el.querySelector(".wish-pile")!, [{ transform: "none" }, { transform: `translateY(${room}px)` }], 1000, IN_OUT);
    run(part("bar"), [{ opacity: 0 }, { opacity: 1 }], 400, "ease-out", 200);
    run(part("avatar"), [{ opacity: 0, transform: "translateY(18px)" }, { opacity: 1, transform: "none" }], 700, OUT, 380);
    run(part("name"), [{ opacity: 1, transform: "translateY(110%)" }, { opacity: 1, transform: "none" }], 800, OUT, 440);
    run(part("sub"), [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], 700, OUT, 560);
  });
  await wait(560 + NAME_READ);
  await until(ready, SHELF_WAIT);

  /* ---- la estantería toma el relevo, y cada cosa va a su sitio ---- */
  const fly = 820;
  // un disco solo ya está de cara en el escritorio: su funda vuelve a girarse hasta ahí
  const alone = !phone && last === 0;
  go(() => {
    part("name").parentElement!.style.overflow = "visible";
    for (const [n, p] of ["avatar", "name", "sub"].entries()) {
      const node = part(p);
      const to = place(p)?.getBoundingClientRect();
      const box = node.getBoundingClientRect();
      // un nombre que en la cabecera ocupa otras líneas llega con su tamaño, no con su ancho
      const scale = p === "name" ? fontOf(place(p)) / fontOf(node) : undefined;
      // y si no cabe igual, por el camino deja paso al de verdad
      if (to && scale && (Math.abs(box.height * scale - to.height) > 6 || Math.abs(box.width * scale - to.width) > 6)) {
        run(node, [{ opacity: 1 }, { opacity: 0 }], 240, "ease-out", 60);
        place(p)!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: 300, fill: "backwards", easing: "ease-out" });
        place(p)!.animate([{ opacity: 1 }, { opacity: 1 }], { duration: 400, delay: 620 });
        run(node, [{ transform: "none" }, { transform: `translate(${(to.left - box.left) * 0.5}px, ${(to.top - box.top) * 0.5}px) scale(${(1 + scale) / 2})` }], fly, SMOOTH);
        continue;
      }
      if (to) run(node, [{ transform: "none" }, { transform: flight(box, to, scale) }], fly, SMOOTH, n * 30);
    }
    // primero aparece la de verdad, detrás del montón, y luego se va el montón
    const pile = el.querySelector(".wish-pile")!;
    if (alone) {
      const pose = open(0, phone, W, H, size);
      run(sleeves[0], [{ transform: pose.transform }, { transform: "translate3d(0, 0, 0) scale(1.2) rotateY(0deg)" }], 560, SMOOTH);
    }
    if (room) run(pile, [{ transform: `translateY(${room}px)` }, { transform: "none" }], 460, SMOOTH);
    run(pile, [{ opacity: 1 }, { opacity: 0 }], room || alone ? 320 : 400, "ease-in-out", room || alone ? 420 : 260);
    run(part("ground"), [{ opacity: 1 }, { opacity: 0 }], 380, "ease-out", room || alone ? 200 : 60);
    run(part("bar"), [{ opacity: 1 }, { opacity: 0 }], 200, "ease-out", 500);
    // con sesión la marca ya está en la barra de la app
    if (!place("logo")) run(part("logo"), [{ opacity: 1 }, { opacity: 0 }], 260, "ease-out");
  });
  await wait(fly + 80);
}

/** en el teléfono la cámara se aleja según el ancho: el canto del disco del centro queda aquí */
const topOf = (W: number, H: number) => H / 2 - W * 0.397;
const fontOf = (e: HTMLElement | null) => (e ? parseFloat(getComputedStyle(e).fontSize) : 1);

/** dónde queda cada funda al abrirse: donde la estantería 3D va a pintar la suya */
function open(k: number, phone: boolean, W: number, H: number, size: number): Pose {
  if (phone) {
    // tumbadas, con el canto de arriba hacia quien mira; las siguientes, por encima
    const tilt = (28 * Math.PI) / 180;
    const top = topOf(W, H) - W * 0.446 * k;
    const y = top + (size * Math.cos(tilt)) / 2 - H / 2;
    return { transform: `translate3d(0, ${y}px, ${(-size * Math.sin(tilt)) / 2}px) rotateX(-28deg)`, shade: 0.05 };
  }
  // de canto, cada una un poco más girada que la de dentro
  const turn = 90 - Math.min(14, 4 * Math.abs(k));
  const rad = (turn * Math.PI) / 180;
  // el canto, que es lo que está más cerca, cae justo donde el de verdad
  const x = k * H * 0.155 - (Math.sign(k) * size * Math.cos(rad)) / 2;
  return {
    transform: `translate3d(${x}px, ${H * (k ? 0.235 : 0.211)}px, ${(-size * Math.sin(rad)) / 2}px) rotateY(${k > 0 ? -turn : turn}deg)`,
    shade: k === 0 ? 0 : Math.abs(k) < 2 ? 0.6 : 0.22,
  };
}
