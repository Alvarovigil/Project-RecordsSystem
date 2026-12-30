"use client";

import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from "react";
import { preload } from "react-dom";
import Avatar from "@/components/ui/Avatar";
import InlineScript from "@/components/ui/InlineScript";
import { PHONE_MAX } from "@/lib/platform";
import { SITE_NAME } from "@/lib/site";
import type { SharedWishes } from "@/lib/wish-link";
import { flight, nameLines, nameWidth, poses, seenKey, type Pose, revealScript } from "@/lib/wish-reveal";
import { PLAIN, sleeveOf } from "./sleeve";

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** lo que se deja leer cada cosa, y lo que se espera como mucho a lo que no ha llegado */
const LOGO_READ = 100;
const NAME_READ = 700;
const COVERS_WAIT = 1500;
const SHELF_WAIT = 700;
/** y si aún no está, las fundas se quedan en su sitio haciendo de estantería */
const STAND_IN = 7000;
/** entre una funda y la siguiente */
const STAGGER = 36;
const GIVE_UP = 14_000;
/** al saltarla no se corta: corre hasta el final a este paso */
const HURRY = 4;

const OUT = "cubic-bezier(0.16, 1, 0.3, 1)";
const SMOOTH = "cubic-bezier(0.32, 0.72, 0, 1)";
/** el montón se abre y no llega a pararse: la cola dura lo que se lee el nombre */
const SETTLE = "cubic-bezier(0.5, 0, 0.1, 1)";
const OPEN = 1500;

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
      clearTimeout(giveUp);
      off();
      // la cabecera de verdad ya está debajo: lo de encima se va
      html.dataset.wishReveal = "out";
      const gone = () => {
        // lo que se animó debajo ya está en su sitio: se suelta
        for (const a of below) a.cancel();
        delete html.dataset.wishReveal;
        delete html.dataset.wishLogo;
        setDone(true);
      };
      el.animate({ opacity: 0 }, { duration: ms, easing: "ease-out", fill: "forwards" });
      // y la capa ya no se interpone
      el.style.pointerEvents = "none";
      setTimeout(gone, Math.max(ms, 320) + 120);
    };
    const below: Animation[] = [];
    const pace = clock();
    let giveUp: ReturnType<typeof setTimeout>;
    const started = () => {
      giveUp = setTimeout(() => end(240), GIVE_UP);
    };
    play(el, { alive: () => alive, ready: () => isReady.current, started, pace, below }).then(
      () => end(140),
      () => end(240),
    );

    const skip = (e: Event) => {
      // terminada, el teclado vuelve a ser de la página
      if (!alive) return;
      if (e instanceof KeyboardEvent) {
        if (e.metaKey || e.ctrlKey || e.altKey || e.key === "Shift") return;
        // Escape e Intro son de la presentación, no del disco que hay debajo
        // y con el tabulador no se va a nada que aún no se ve
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.repeat) return;
      }
      if (pace.hurry()) for (const a of [...el.getAnimations({ subtree: true }), ...below]) a.updatePlaybackRate(HURRY);
      else end(240);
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
  // con mala red manda el logo: las portadas esperan a que la página arranque
  preload("/logo.svg", { as: "image", fetchPriority: "high" });
  const { name, avatar, records } = wishes;
  const lines = nameLines(name);
  return (
    <>
      <InlineScript code={revealScript(code)} />
      <div ref={root} aria-hidden className="wish-reveal fixed inset-0 z-[80] touch-none select-none overflow-hidden text-paper">
        <div data-part="ground" className="absolute inset-0 bg-ink" />

        <div className="absolute inset-x-0 top-[12dvh] flex flex-col items-center px-[var(--gutter)] text-center md:top-[13dvh]">
          <div data-part="avatar" className="flex opacity-0">
            <Avatar name={name} src={avatar} size="xl" />
          </div>
          <div
            data-lines={lines.length > 1 ? lines.length : undefined}
            className="wish-name-big mt-4 flex flex-col items-center whitespace-nowrap font-medium md:mt-5"
            style={{ "--n": nameWidth(lines) } as CSSProperties}
          >
            {lines.map((line, i) => (
              // la máscara baja lo justo para las colas de la «g» y la «y», sin separar las líneas
              <div key={i} className="-mb-[0.16em] overflow-hidden pb-[0.16em]">
                <span data-part={`name-${i}`} className="block w-fit opacity-0">
                  {line}
                </span>
              </div>
            ))}
          </div>
          <span data-part="sub" className="mt-3 block text-heading leading-snug tracking-normal text-content-secondary opacity-0 md:text-title md:leading-snug md:tracking-normal">
            Lista de deseos
          </span>
        </div>

        <div className="wish-pile absolute inset-0">
          {poses(records.length, at).map(({ k, i }) => (
            <div key={k} data-k={k} className="wish-sleeve absolute left-1/2 top-1/2 bg-surface opacity-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={sleeveOf(records[i])} alt="" decoding="async" fetchPriority={k === 0 ? "auto" : "low"} className="h-full w-full object-cover" />
              {/* el canto del que queda en medio, que de lado no sería nada */}
              {k === 0 && (
                <div className="wish-spine absolute left-0 top-0 h-full overflow-hidden bg-surface">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={sleeveOf(records[i])} alt="" fetchPriority="low" className="h-full w-full max-w-none scale-125 object-cover blur-lg" />
                </div>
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
            <img src="/logo.svg" fetchPriority="high" alt={SITE_NAME} width={984} height={249} className="block h-auto w-full" />
          </div>
        </div>
      </div>
    </>
  );
}

/** las esperas de la presentación, que se pueden acelerar a mitad */
function clock() {
  let rate = 1;
  const pending = new Set<{ left: number; since: number; timer: ReturnType<typeof setTimeout>; ok: () => void }>();
  return {
    rate: () => rate,
    wait: (ms: number) =>
      new Promise<void>((ok) => {
        const one = { left: ms, since: performance.now(), ok, timer: setTimeout(() => {}) };
        const done = () => {
          pending.delete(one);
          ok();
        };
        one.ok = done;
        one.timer = setTimeout(done, Math.max(0, ms) / rate);
        pending.add(one);
      }),
    /** falso si ya iba deprisa */
    hurry: () => {
      if (rate > 1) return false;
      rate = HURRY;
      for (const one of pending) {
        clearTimeout(one.timer);
        one.timer = setTimeout(one.ok, Math.max(0, one.left - (performance.now() - one.since)) / rate);
      }
      return true;
    },
  };
}

/** la que se ve: con sesión, la cabecera está dos veces y una siempre escondida */
const place = (what: string) =>
  [...document.querySelectorAll<HTMLElement>(`[data-wish="${what}"]`)].find((e) => e.getClientRects().length > 0) ?? null;

type Stage = {
  alive: () => boolean;
  ready: () => boolean;
  started: () => void;
  pace: ReturnType<typeof clock>;
  /** lo que se anima fuera de la capa, para soltarlo al acabar */
  below: Animation[];
};

async function play(el: HTMLElement, { alive, ready, started, pace, below }: Stage) {
  const { wait } = pace;
  const part = (p: string) => el.querySelector<HTMLElement>(`[data-part="${p}"]`)!;
  const run = (node: Element, to: Keyframe[], duration: number, easing: string, delay = 0) => {
    const a = node.animate(to, { duration, easing, delay, fill: "both" });
    a.playbackRate = pace.rate();
    return a;
  };
  const names = [...el.querySelectorAll<HTMLElement>('[data-part^="name-"]')];
  const person = ["avatar", ...names.map((n) => n.dataset.part!), "sub"];
  const go = (stage: () => void) => {
    if (!alive()) throw new Error("fin");
    stage();
  };
  const until = async (ok: () => boolean, most: number) => {
    for (let t = 0; alive() && !ok() && t < most; t += 40) await wait(40);
  };

  const logoImg = part("logo").firstElementChild as HTMLImageElement;
  const shown = () => (document.documentElement.dataset.wishLogo = "");
  logoImg.decode().then(shown, shown);
  // en una pestaña de fondo no se gasta: empieza cuando se mira
  const rise = logoImg.getAnimations()[0];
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
      // una portada a medio bajar no se enseña: entra entera, o la lisa
      return img
        .decode()
        .catch(() => {
          img.src = PLAIN;
        })
        .then(() => s.setAttribute("data-here", ""));
    }),
  );
  await rise?.finished.catch(() => {});
  await Promise.all([wait(LOGO_READ), Promise.race([covers, wait(COVERS_WAIT)])]);

  if (still) {
    go(() => {
      run(part("logo"), [{ opacity: 1 }, { opacity: 0 }], 300, "ease-out");
      for (const p of person) run(part(p), [{ opacity: 0 }, { opacity: 1 }], 400, "ease-out", 200);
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
  // el orden en que llegan es el que tienen abiertas, para que ninguna atraviese
  // a otra: en el escritorio tapan las del centro; en el teléfono, las de abajo
  const over = (s: HTMLElement) => (phone ? -s.dataset.k! : -Math.abs(+s.dataset.k!));
  const order = [...sleeves].sort((a, b) => over(a) - over(b));
  const size = sleeves[0].offsetWidth;
  go(() => {
    const logo = part("logo");
    run(logo, [{ transform: "none" }, { transform: flight(logo.getBoundingClientRect(), rest) }], 900, SMOOTH);
    order.forEach((s, n) => {
      // sin animar: una opacidad animada aplana lo que lleva dentro, y el canto dejaría de verse
      s.style.opacity = "1";
      s.style.zIndex = String(n);
      // el viaje va en `translate`, aparte del giro: así el montón se abre sin esperar a que se pose
      run(s, [{ translate: `0px ${from * (H / 2 + size * 0.6)}px` }, { translate: "0px 0px" }], 760, OUT, n * STAGGER);
    });
  });
  await wait(last * STAGGER + 270);

  /* ---- el montón se abre como la estantería, y detrás está de quién es ---- */
  go(() => {
    order.forEach((s) => {
      const pose = open(+s.dataset.k!, phone, W, H, size);
      run(s, [{ transform: "none" }, { transform: pose.transform }], OPEN, SETTLE);
      run(s.querySelector('[data-part="shade"]')!, [{ opacity: 0 }, { opacity: pose.shade }], OPEN, SETTLE);
    });
    run(el.querySelector(".wish-pile")!, [{ transform: "none" }, { transform: `translateY(${room}px)` }], OPEN, SETTLE);
    run(part("bar"), [{ opacity: 0 }, { opacity: 1 }], 400, "ease-out", 200);
    run(part("avatar"), [{ opacity: 0, transform: "translateY(18px)" }, { opacity: 1, transform: "none" }], 700, OUT, 380);
    names.forEach((line, i) =>
      run(line, [{ opacity: 1, transform: "translateY(118%)" }, { opacity: 1, transform: "none" }], 800, OUT, 440 + i * 70),
    );
    run(part("sub"), [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], 700, OUT, 560);
  });
  await wait(560 + NAME_READ);
  await until(ready, SHELF_WAIT);

  /* ---- la estantería toma el relevo, y cada cosa va a su sitio ---- */
  const fly = 820;
  // un disco solo ya está de cara en el escritorio: su funda vuelve a girarse hasta ahí
  const alone = !phone && last === 0;
  const pile = el.querySelector(".wish-pile")!;
  go(() => {
    for (const n of names) n.parentElement!.style.overflow = "visible";
    for (const p of person) {
      const node = part(p);
      const spot = place(p);
      if (!spot) continue;
      // la misma letra en los dos sitios: llega con el cuerpo del de verdad, no con su ancho
      const scale = p === "avatar" ? undefined : fontOf(spot) / fontOf(node);
      run(node, [{ transform: "none" }, { transform: flight(node.getBoundingClientRect(), spot.getBoundingClientRect(), scale) }], fly, SMOOTH, p === "avatar" ? 0 : p === "sub" ? 95 : 80);
    }
    if (alone) {
      const pose = open(0, phone, W, H, size);
      run(sleeves[0], [{ transform: pose.transform }, { transform: "translate3d(0, 0, 0) scale(1.2) rotateY(0deg)" }], 560, SMOOTH);
    }
    if (room) run(pile, [{ transform: `translateY(${room}px)` }, { transform: "none" }], 460, SMOOTH);
  });
  const flown = pace.wait(fly);
  if (!ready()) {
    await flown;
    await until(ready, STAND_IN);
    // recién pintada aún se está colocando y le faltan portadas
    await wait(500);
  }
  go(() => {
    // primero aparece la de verdad, detrás del montón, y luego se va el montón
    run(pile, [{ opacity: 1 }, { opacity: 0 }], room || alone ? 320 : 400, "ease-in-out", room || alone ? 420 : 260);
    run(part("ground"), [{ opacity: 1 }, { opacity: 0 }], 380, "ease-out", room || alone ? 200 : 60);
    run(part("bar"), [{ opacity: 1 }, { opacity: 0 }], 200, "ease-out", 500);
    // lo que acompaña al nombre, cuando ha llegado; y los mandos, los últimos
    for (const [what, delay] of [["rest", 640], ["late", 720], ["nav", 720]] as const)
      for (const node of document.querySelectorAll(what === "nav" ? '[data-wish="nav"] > *' : `[data-wish="${what}"]`))
        below.push(run(node, [{ opacity: 0 }, { opacity: 1 }], 420, "ease-out", delay));
    // con sesión la marca ya está en la barra de la app
    if (!place("logo")) run(part("logo"), [{ opacity: 1 }, { opacity: 0 }], 260, "ease-out");
  });
  await wait(1100);
}

/** en el teléfono la cámara se aleja según el ancho: el canto del disco del centro queda aquí */
const topOf = (W: number, H: number) => H / 2 - W * 0.397;
const NEAR = 1.4;
const fontOf = (e: HTMLElement | null) => (e ? parseFloat(getComputedStyle(e).fontSize) : 1);

/** dónde queda cada funda al abrirse: donde la estantería 3D va a pintar la suya */
function open(k: number, phone: boolean, W: number, H: number, size: number): Pose {
  if (phone) {
    // tumbadas, con el canto de arriba hacia quien mira; las siguientes, por encima
    const tilt = (28 * Math.PI) / 180;
    const top = topOf(W, H) + W * ([0, 0.446, 0.89, 1.285][-k] ?? 0);
    const y = top + (size * Math.cos(tilt)) / 2 - H / 2;
    return { transform: `translate3d(0, ${y}px, ${(-size * Math.sin(tilt)) / 2}px) rotateX(-28deg)`, shade: 0.05 };
  }
  // de canto, cada una un poco más girada que la de dentro
  const turn = 90 - Math.min(14, 4 * Math.abs(k));
  const rad = (turn * Math.PI) / 180;
  // la estantería las tiene más cerca que el montón
  size *= NEAR;
  // el canto, que es lo que está más cerca, cae justo donde el de verdad
  const x = k * H * 0.155 - (Math.sign(k) * size * Math.cos(rad)) / 2;
  return {
    transform: `translate3d(${x}px, ${H * (k ? 0.341 : 0.317)}px, ${(-size * Math.sin(rad)) / 2}px) rotateY(${k > 0 ? -turn : turn}deg) scale(${NEAR})`,
    shade: k === 0 ? 0 : k === 1 ? 0.75 : k > 1 ? 0.45 : k === -1 ? 0.3 : 0.1,
  };
}
