"use client";

import { useEffect, useRef, useState } from "react";
import EntryDoor from "./landing/EntryDoor";
import ShelfBackdrop from "./ShelfBackdrop";
import SoundGate from "./landing/SoundGate";
import { at } from "./landing/pieces";
import AboutProject from "./landing/AboutProject";
import AppDoor from "./landing/AppDoor";
import Grain from "./landing/Grain";
import Preloader from "./landing/Preloader";
import TextRoll from "./landing/TextRoll";
import What from "./landing/What";
import Islands from "./landing/Islands";
import Steps from "./landing/Steps";
import Uses from "./landing/Uses";
import Community from "@/components/landing/Community";
import Closing from "./landing/Closing";
import type { HouseRack } from "@/lib/house-racks";
import { useInstall } from "@/hooks/useInstall";

/**
 * The front door.
 *
 * Built like a record sleeve rather than a product page: the mark at the top,
 * the collection running full-bleed underneath, and the contents listed at the
 * foot of the first screen. Everything below is one chapter per idea, arriving
 * as you reach it.
 *
 * The shelf behind it all is the real carousel from the product, drifting and
 * inert — see ShelfBackdrop.
 */
export default function Landing({ authFailed = false, racks }: { authFailed?: boolean; racks: HouseRack[] }) {
  const { ready, standalone } = useInstall();

  /**
   * Installed and signed out: the app's own first screen, not the pitch.
   *
   * The condition is `standalone`, never `!ready` — and that distinction is
   * the whole of it. This page is the public landing: it is server-rendered,
   * it is what a crawler and a first-time visitor receive, and holding it
   * blank until the client had measured would have shipped an empty document
   * to everyone to spare installed users a single frame. `ready` is false on
   * the server and true on the very first client render (the store measures
   * at import), so a home-screen launch swaps in the same commit — and the
   * only thing that would have been heavy about that frame, the WebGL shelf,
   * is a `ssr: false` dynamic import that has not begun to load yet.
   */
  if (ready && standalone) return <AppDoor />;

  return (
    /* la barra ocupa su sitio en todas las pantallas; aquí la página pasa por debajo */
    <main className="relative bg-ink text-paper md:-mt-[var(--topnav-h)]">
      {/* de vuelta de Google con un fallo, el aviso va antes que la presentación */}
      {!authFailed && <Preloader />}
      <Backdrop />
      <BigMark />
      {authFailed && <AuthFailed />}
      <SoundGate />
      <AboutProject />

      {/* ---------------------------------------------------------- screen 1 */}
      <section className="landing-hides relative z-10 flex min-h-[100svh] flex-col">
        {/* the shelf is fixed and the page rises over it: this rides on the
            page's edge, under the index, so the edge never shows as a cut */}
        <div aria-hidden className="hero-fade" />
        {/**
         * On a phone this row held three things across 390 pixels: a two-line
         * claim, a 64px wordmark absolutely centred over the middle of it, and
         * a sign-in link — and they printed on top of each other. Stacked
         * instead: the mark first, in the middle, where a mark goes; the claim
         * under it; and signing in pinned to the corner on its own. From `sm`
         * up there is room for the row that was designed, and it comes back.
         */}
        {/* the contents of the record, at the foot of the sleeve */}
        {/* en el teléfono, por encima de las pestañas */}
        <div className="mt-auto px-5 pb-[calc(var(--tabbar-h)+1.25rem)] text-center sm:px-8 md:pb-7">
          {/**
           * A door, not a caption.
           *
           * "Empieza por aquí" was a label pointing at four words that scroll
           * the page — an instruction about navigation on a screen whose job
           * is to get somebody in. This is the one place the landing asks for
           * anything, so it asks: a button, and the word that answers the
           * question everybody has about a thing like this before they answer
           * anything else.
           */}
          <div className="load-rise">
            <EntryDoor variant="hero" />
          </div>
          <ul className="mt-7 flex flex-col items-center leading-[0.92]">
            {INDEX.map((c, i) => (
              <li key={c.id} className="load-rise" style={at(i + 1)}>
                <a
                  href={`#${c.id}`}
                  className="roll-link block text-[34px] uppercase tracking-[-0.01em] text-paper/85 transition hover:text-paper sm:text-[46px] md:text-[58px]"
                >
                  <TextRoll>{c.word}</TextRoll>
                </a>
              </li>
            ))}
          </ul>

          {/* the other door to Sobre el proyecto, for a screen with no spare
              corners — see AboutProject */}
          <button
            onClick={() => window.dispatchEvent(new CustomEvent("rackr:about"))}
            className="hit mt-8 text-micro uppercase tracking-[0.05em] text-paper/60 transition hover:text-paper md:hidden"
          >
            Sobre el proyecto
          </button>
        </div>
      </section>

      {/* ------------------------------------------------- below the hero
          Un solo recorrido, en cinco capítulos numerados y un cierre: qué es, por qué, cómo
          funciona, para qué te sirve, la comunidad y empezar. Un mismo disco (THREAD, en
          sample.ts) los atraviesa todos. */}
      <div className="landing-hides relative z-10 bg-ink">
        <What />
        <Islands />
        <Steps />
        <Uses />
        <Community racks={racks} />
        <Closing />
      </div>
    </main>
  );
}

/**
 * The shelf as wallpaper, dissolving upward into black so the sleeves stay
 * whole where nothing is written and disappear where the reading starts.
 */
function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 select-none">
      <div className="landing-blur absolute inset-0">
        <ShelfBackdrop />
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-ink from-[14%] via-ink/20 via-[46%] to-transparent" />
      <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-ink/80 to-transparent" />
      {/* There was a red bloom behind the wordmark here — the accent colour,
          at 6%, blurred across 620px. The accent earns its keep by being rare
          and by meaning something: it marks what is live or unread. Spent as
          atmosphere behind a logo it stops being a signal and starts being a
          tint, and it warmed the whole page off the near-black everything else
          is built on. */}
      <Grain />
    </div>
  );
}

/**
 * El logo de la cabecera: grande al llegar, y al bajar encoge, se va y le deja
 * el sitio al de la barra.
 *
 * Nunca hay dos a la vez. Mientras este se ve lleva `data-big-mark`, y con eso
 * el CSS esconde el de la barra desde el primer fotograma, sin esperar al
 * código; al quitárselo aparece. No viaja hasta él a propósito: tendría que
 * cruzar por encima de las secciones. Y va por debajo de la barra, no al lado:
 * por debajo de 1300 px no caben en la misma fila.
 *
 * Sale de la posición de la página y no de un reloj: se puede llegar a mitad con
 * un enlace, o rebotar arriba, y en los dos casos tiene que estar donde toca.
 * Solo se mueven transform y opacity.
 */
function BigMark() {
  const ref = useRef<HTMLDivElement>(null);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const el = ref.current;
      if (!el) return;
      const t = Math.min(1, Math.max(0, window.scrollY / (window.innerHeight * 0.4)));
      const e = t * t * (3 - 2 * t);
      el.style.transform = `scale(${1 - 0.62 * e})`;
      // entero mientras encoge, y fuera en el último tramo
      el.style.opacity = String(Math.min(1, (1 - e) * 2.5));
      el.style.setProperty("--claim", String(Math.max(0, 1 - t * 4)));
      setGone(t === 1);
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(read);
    };
    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div data-big-mark={gone ? undefined : ""} className="big-mark">
      <div ref={ref} className="flex origin-top flex-col items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.svg" alt="Rackr Club" className="h-[var(--mark-max)] w-auto" />
        <p className="hidden text-sub uppercase leading-tight tracking-[0.05em] text-paper/80 opacity-[var(--claim,1)] md:block">
          Your records. Your people.
        </p>
      </div>
    </div>
  );
}

/** the first screen doubles as the table of contents */
const INDEX = [
  { id: "el-club", word: "El club" },
  { id: "colecciona", word: "Colecciona" },
  { id: "proyecta", word: "Proyecta" },
  { id: "comparte", word: "Comparte" },
];

/**
 * Coming back from Google without a session.
 *
 * The callback sends you here with `?auth=error`, and for a long time nothing
 * read it: the landing simply appeared again, which reads as "the button does
 * nothing". One line that says what happened and that it is safe to retry.
 */
function AuthFailed() {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <div
      role="alert"
      className="fixed inset-x-4 z-[90] mx-auto flex max-w-md items-center gap-3 rounded-lg bg-surface-overlay px-4 py-3 text-sub text-content shadow-toast"
      style={{ top: "calc(var(--safe-top) + 16px)" }}
    >
      <p className="flex-1">No se ha podido entrar con Google. Prueba otra vez.</p>
      <button
        type="button"
        onClick={() => {
          setOpen(false);
          // otherwise a reload brings the same notice back for an attempt
          // that is already over
          window.history.replaceState(null, "", "/");
        }}
        className="pressable -mr-1 px-2 py-1 text-content-secondary"
        aria-label="Cerrar el aviso"
      >
        Cerrar
      </button>
    </div>
  );
}
