"use client";

import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from "react";
import { preload } from "react-dom";
import type { Arrival } from "@/components/VinylShelf3D";
import Avatar from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import InlineScript from "@/components/ui/InlineScript";
import { PHONE_MAX } from "@/lib/platform";
import { SITE_NAME } from "@/lib/site";
import { discsWord, type SharedWishes } from "@/lib/wish-link";
import { nameLines, nameWidth, revealScript, seenKey } from "@/lib/wish-reveal";
import CoverTrail from "./CoverTrail";
import { sleeveOf } from "./sleeve";

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** lo que tarda cada disco en subir y encenderse, y lo que espera al de al lado */
const RISE = 2200;
const STEP = 170;
/** hasta el último que se ve a los lados */
const FAR = 6;
/** la tarjeta se va, y los discos ya vienen */
const CARD = 700;
const AFTER_CARD = 260;
/** lo que se espera como mucho a que la estantería esté pintada */
const SHELF_WAIT = 8000;
const GIVE_UP = 14_000;
/** al saltarla no se corta: corre hasta el final a este paso */
const HURRY = 6;

/** las fundas que salen por detrás de la tarjeta */
const PASSING = 14;

/** arranca de cero y frena largo: lo mueve la estantería */
const settle = (t: number) => 1 - (1 - t * t * (3 - 2 * t)) ** 3;
const FADE = "ease-in-out";

type Props = {
  code: string;
  wishes: SharedWishes;
  /** por aquí se le dice a la estantería cuánto ha llegado cada disco */
  arrival: Arrival;
  /** lo de debajo ya se puede enseñar */
  ready: boolean;
  /** ya no tapa nada: se ha visto entera, se ha saltado o no ha llegado a salir */
  onDone: () => void;
};

/**
 * La invitación a una lista de deseos: una tarjeta con de quién es y «Ver».
 *
 * Por detrás salen sus fundas al paso del cursor (CoverTrail).
 * Al abrirla, la tarjeta se va y los discos suben a su sitio desde abajo
 * mientras les llega la luz, del centro a los lados; con ellos salen la cabecera
 * y los mandos. Los discos son los de la estantería de verdad: no hay nada que
 * cambiar por otra cosa al final. Mientras se lee, el 3D se carga detrás.
 *
 * La tarjeta llega en el HTML apagada. La enciende el guion de abajo, así que
 * sin JavaScript, o si ya se ha abierto en esta pestaña, no llega a salir. Si la
 * página no arranca, el mismo guion la quita.
 */
export default function WishReveal({ code, wishes, arrival, ready, onDone }: Props) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (done) onDone();
  }, [done, onDone]);
  /** las fundas de detrás no van en el HTML: con mala red, antes la tarjeta */
  const [train, setTrain] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const mine = useRef(false);
  const isReady = useRef(ready);
  useEffect(() => {
    isReady.current = ready;
  }, [ready]);

  useBeforePaint(() => {
    const html = document.documentElement;
    const el = root.current;
    if (!el || !card.current) return;
    const face = card.current;
    if (!mine.current && html.dataset.wishReveal !== "on") {
      // sin el guion: se ha llegado navegando por la app, o ya se ha abierto
      let seen = true;
      try {
        seen = Boolean(sessionStorage.getItem(seenKey(code)));
      } catch {}
      if (seen) return setDone(true);
      html.dataset.wishLogo = "";
    }
    mine.current = true;
    html.dataset.wishReveal = "on";
    clearTimeout((window as { wishReveal?: number }).wishReveal);
    setTrain(true);
    // el teclado, en la tarjeta y no en la página de debajo
    face.focus({ preventScroll: true });

    let alive = true;
    let opened = false;
    let giveUp: ReturnType<typeof setTimeout>;
    const below: Animation[] = [];
    const pace = clock();
    const end = (ms: number) => {
      if (!alive) return;
      alive = false;
      clearTimeout(giveUp);
      off();
      html.dataset.wishReveal = "out";
      const gone = () => {
        // lo que se animó debajo ya está en su sitio: se suelta
        for (const a of below) a.cancel();
        delete html.dataset.wishReveal;
        delete html.dataset.wishLogo;
        delete html.dataset.wishOpen;
        arrival.current = null;
        setDone(true);
      };
      el.animate({ opacity: 0 }, { duration: ms, easing: "ease-out", fill: "forwards" });
      // y la capa ya no se interpone
      el.style.pointerEvents = "none";
      setTimeout(gone, Math.max(ms, 320) + 120);
    };
    const open = () => {
      opened = true;
      try {
        sessionStorage.setItem(seenKey(code), "1");
      } catch {}
      giveUp = setTimeout(() => end(240), GIVE_UP);
      if (!isReady.current) setWaiting(true);
      play(el, { alive: () => alive, ready: () => isReady.current, pace, below, arrival }).then(
        () => end(140),
        () => end(300),
      );
    };
    const hurry = () => {
      if (pace.hurry()) for (const a of [...el.getAnimations({ subtree: true }), ...below]) a.updatePlaybackRate(HURRY);
      else end(240);
    };

    const press = (e: MouseEvent) => {
      if (opened) hurry();
      else if (face.contains(e.target as Node)) open();
    };
    const key = (e: KeyboardEvent) => {
      // terminada, el teclado vuelve a ser de la página
      if (!alive || e.metaKey || e.ctrlKey || e.altKey || e.key === "Shift") return;
      // las teclas son de la tarjeta, no del disco que hay debajo
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (opened) hurry();
      else if (e.key === "Tab") face.querySelector("button")?.focus();
      else if (e.key === "Enter" || e.key === " " || e.key === "Escape") open();
    };
    el.addEventListener("click", press);
    window.addEventListener("keydown", key, { capture: true });
    const off = () => window.removeEventListener("keydown", key, { capture: true });
    // se pulsó antes de que la página arrancara
    if (html.dataset.wishOpen !== undefined) open();
    return () => {
      alive = false;
      arrival.current = null;
      clearTimeout(giveUp);
      off();
      el.removeEventListener("click", press);
      for (const a of [...el.getAnimations({ subtree: true }), ...below]) if (!(a instanceof CSSAnimation)) a.cancel();
      delete html.dataset.wishReveal;
    };
    // una vez, al llegar
  }, []);

  if (done) return null;
  // con mala red manda la tarjeta: las portadas esperan a que la página arranque
  preload("/logo.svg", { as: "image", fetchPriority: "high" });
  const { name, avatar, records } = wishes;
  const lines = nameLines(name);
  return (
    <>
      <InlineScript code={revealScript(code)} />
      <div ref={root} className="wish-reveal fixed inset-0 z-[80] touch-none select-none overflow-hidden text-paper">
        <div data-part="ground" className="absolute inset-0 bg-ink" />
        {train && (
          <div data-part="train">
            <CoverTrail covers={records.slice(0, PASSING).map(sleeveOf)} />
          </div>
        )}
        <div className="absolute inset-0 flex items-center justify-center">
          {/* cuadrada, como una funda */}
          <div
            ref={card}
            role="dialog"
            aria-modal
            aria-label={`Lista de deseos de ${name}`}
            tabIndex={-1}
            className="wish-card flex aspect-square cursor-pointer flex-col justify-between border border-line bg-ink/55 p-5 backdrop-blur-2xl outline-none"
          >
            <div className="flex items-center justify-between gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.svg" fetchPriority="high" alt={SITE_NAME} width={984} height={249} className="block h-[22px] w-auto" />
              {records.length > 0 && <span className="text-caption text-content-secondary">{discsWord(records.length)}</span>}
            </div>
            <div className="flex items-end justify-between gap-4">
              <div className="min-w-0">
                <span className="mb-3 flex">
                  <Avatar name={name} src={avatar} size="md" />
                </span>
                <p className="text-caption text-content-secondary">Lista de deseos de</p>
                <p className="wish-name-card mt-1 whitespace-nowrap font-medium" style={{ "--n": nameWidth(lines) } as CSSProperties}>
                  {lines.map((line, i) => (
                    <span key={i} className="block">
                      {line}
                    </span>
                  ))}
                </p>
              </div>
              <Button variant="primary" size="sm" className={`shrink-0 ${waiting ? "animate-pulse" : ""}`}>
                Ver
              </Button>
            </div>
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

type Stage = {
  alive: () => boolean;
  ready: () => boolean;
  pace: ReturnType<typeof clock>;
  arrival: Arrival;
  /** lo que se anima fuera de la capa, para soltarlo al acabar */
  below: Animation[];
};

async function play(el: HTMLElement, { alive, ready, pace, below, arrival }: Stage) {
  const { wait } = pace;
  const run = (node: Element, to: Keyframe[], duration: number, easing: string, delay = 0) => {
    const a = node.animate(to, { duration, easing, delay, fill: "both" });
    a.playbackRate = pace.rate();
    return a;
  };
  for (let t = 0; alive() && !ready() && t < SHELF_WAIT; t += 40) await wait(40);
  if (!alive()) return;
  // sin movimiento, la capa entera se funde
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) throw new Error("fin");

  const ground = el.querySelector('[data-part="ground"]')!;
  const card = el.querySelector(".wish-card")!;
  // un disco solo, en el escritorio, ya está de cara: ese, como la cuadrícula, solo se enciende
  const alone = window.innerWidth > PHONE_MAX && Boolean(document.querySelector("[data-alone]"));
  const rises = Boolean(document.querySelector("main canvas")) && !alone;

  // si aún estaba entrando, se va desde donde esté
  run(card, [{ opacity: getComputedStyle(card).opacity }, { opacity: 0 }], CARD * 0.8, FADE);
  run(card, [{ translate: "0 0" }, { translate: "0 -20px" }], CARD, "cubic-bezier(0.45, 0, 0.1, 1)");
  const train = el.querySelector('[data-part="train"]');
  if (train) run(train, [{ opacity: 1 }, { opacity: 0 }], CARD, FADE);
  if (rises) {
    // el reloj es una animación más: al saltarla, se acelera con las otras
    const time = run(ground, [{ translate: "0px" }, { translate: "0px" }], RISE + FAR * STEP, "linear", AFTER_CARD);
    arrival.current = (away) =>
      settle(Math.min(1, Math.max(0, (Number(time.currentTime ?? 0) - AFTER_CARD - Math.min(away, FAR) * STEP) / RISE)));
  }
  // se retira cuando a los discos ya les da algo de luz: a oscuras se verían las siluetas
  run(ground, [{ opacity: 1 }, { opacity: 0 }], rises ? 900 : 1600, FADE, rises ? 560 : AFTER_CARD);
  // de quién es y la marca, mientras suben; los mandos, los últimos
  for (const node of document.querySelectorAll<HTMLElement>('[data-wish]:not([data-wish="nav"]), [data-wish="nav"] > *')) {
    const last = !node.dataset.wish || node.dataset.wish === "late";
    below.push(run(node, [{ opacity: 0 }, { opacity: 1 }], 1100, FADE, last ? 1900 : 1000));
  }
  await wait(AFTER_CARD + RISE + FAR * STEP);
}
