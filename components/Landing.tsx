"use client";

import { useEffect, useRef, useState } from "react";
import SignInButton from "./SignInButton";
import EntryDoor from "./landing/EntryDoor";
import ShelfBackdrop from "./ShelfBackdrop";
import SoundGate from "./landing/SoundGate";
import AboutProject from "./landing/AboutProject";
import AppDoor from "./landing/AppDoor";
import Grain from "./landing/Grain";
import { MotionConfig } from "framer-motion";
import Islands from "./landing/Islands";
import Hop from "./landing/Hop";
import CollectSheet from "./landing/CollectSheet";
import WishDrift from "./landing/WishDrift";
import PeopleSheet from "./landing/PeopleSheet";
import Together from "./landing/Together";
import ClubActivity from "./landing/ClubActivity";
import Closing from "./landing/Closing";
import useOverLight from "./landing/useOverLight";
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
export default function Landing({ authFailed = false }: { authFailed?: boolean }) {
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
    <main className="relative bg-ink text-paper">
      <Backdrop />
      <StickyMark />
      {/**
       * The header is fixed with the mark it sits beside.
       *
       * Half a header that scrolls and half that does not is two headers.
       * The claim and the way in belong to the whole page, the same way the
       * wordmark does, so they stay in the corners while everything else
       * moves underneath. On a phone the mark is centred above them and this
       * row is what is left, so it starts below it.
       */}
      {/* Dimmed, not hidden, while the door is up: the corners keep saying
          what this is and where the way in is, without competing with the
          screen doing the introducing. */}
      {/**
       * Desktop only.
       *
       * On a phone the mark is centred at the top and there is no room beside
       * it for anything else — the claim printed through it and the sign-in
       * link sat on its shoulder. Both have somewhere better to be: the claim
       * is on the door, in the tab and on every shared card, and the way in is
       * the button in the middle of the screen that says Entrar gratis.
       */}
      <Corner>
        {/* Not a link — the claim of the whole thing, held in the corner.
            Two sentences, and the full stop between them is doing the work:
            it makes the second half land as a separate promise rather than
            as a list of two nouns. */}
        <span className="max-w-[46vw] text-micro uppercase leading-tight tracking-[0.05em] text-paper/80 sm:max-w-none sm:text-sub">
          Your records. Your people.
        </span>

        {/* hide-in-app: Google will not sign in from another app's browser */}
        <div className="hide-in-app pointer-events-auto">
          <SignInButton variant="quiet" />
        </div>
      </Corner>

      {authFailed && <AuthFailed />}
      <SoundGate />
      <AboutProject />

      {/* ---------------------------------------------------------- screen 1 */}
      <section className="landing-hides relative z-10 flex min-h-[100svh] flex-col">
        {/**
         * On a phone this row held three things across 390 pixels: a two-line
         * claim, a 64px wordmark absolutely centred over the middle of it, and
         * a sign-in link — and they printed on top of each other. Stacked
         * instead: the mark first, in the middle, where a mark goes; the claim
         * under it; and signing in pinned to the corner on its own. From `sm`
         * up there is room for the row that was designed, and it comes back.
         */}
        {/* the contents of the record, at the foot of the sleeve */}
        {/* pb-28 on a phone: the now-playing bar and the "sobre el proyecto"
            link are both fixed to the bottom, and the index used to run
            straight underneath them. */}
        <div className="mt-auto px-5 pb-28 text-center sm:px-8 sm:pb-7">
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
          <EntryDoor variant="hero" />
          <ul className="mt-7 flex flex-col items-center leading-[0.92]">
            {INDEX.map((c) => (
              <li key={c.id}>
                <a
                  href={`#${c.id}`}
                  className="block overflow-hidden text-[34px] uppercase tracking-[-0.01em] text-paper/85 transition hover:text-paper sm:text-[46px] md:text-[58px]"
                >
                  {c.word}
                </a>
              </li>
            ))}
          </ul>

          {/* the other door to Sobre el proyecto, for a screen with no spare
              corners — see AboutProject */}
          <button
            onClick={() => window.dispatchEvent(new CustomEvent("rackr:about"))}
            className="hit mt-8 text-micro uppercase tracking-[0.05em] text-paper/60 transition hover:text-paper sm:hidden"
          >
            Sobre el proyecto
          </button>
        </div>
      </section>

      {/* ------------------------------------------------- below the hero
          De la pregunta a la respuesta, y luego por partes: por qué existe,
          probarlo saltando de disco en disco, meter los tuyos, los que te
          faltan, la gente, juntar dos colecciones, la actividad y la puerta.
          La forma sigue siendo la de F11: negro, con dos hojas claras. */}
      <MotionConfig reducedMotion="user">
        <div className="landing-hides relative z-10 bg-ink">
          <Islands />
          <Hop />
          <CollectSheet />
          <WishDrift />
          <PeopleSheet />
          <Together />
          <ClubActivity />
          <Closing />
        </div>
      </MotionConfig>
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
      <div className="absolute inset-0 bg-gradient-to-t from-ink from-[14%] via-ink/55 via-[52%] to-transparent" />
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
 * The wordmark, pinned to the window and shrinking as you go.
 *
 * A landing that scrolls past its own name loses the only thing every section
 * has in common. Keeping it fixed makes the mark the constant the page is hung
 * from — but at hero size it would sit on top of the writing, so it gives up
 * height as you leave the top: full size while you are still looking at the
 * cover, a signature by the time you are reading.
 *
 * Driven by scroll position rather than by a CSS animation because the size
 * has to be a function of where the page IS, not of how long something has
 * been running — you can arrive halfway down with a fragment link, or bounce
 * back up on a trackpad, and both have to land on the right size. Height and a
 * transform only, read once per frame.
 */
function StickyMark() {
  const [t, setT] = useState(0);
  const band = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      // over the first 40% of a screen: by the time the hero is leaving, the
      // mark has finished shrinking and stops competing with the text
      const span = window.innerHeight * 0.4;
      setT(Math.min(1, Math.max(0, window.scrollY / span)));
      // the black band stops at a light sheet's edge: the sheet brings its own
      // pale veil (LightSheet), so the line between the two is the sheet's edge
      const el = band.current;
      if (!el) return;
      const h = el.offsetHeight;
      let top = 0;
      let bottom = 0;
      document.querySelectorAll("[data-land-light]").forEach((sheet) => {
        const r = sheet.getBoundingClientRect();
        if (r.bottom <= 0 || r.top >= h) return;
        if (r.top <= 0) top = Math.max(top, Math.min(h, r.bottom));
        else bottom = Math.max(bottom, h - r.top);
      });
      el.style.clipPath = top || bottom ? `inset(${top}px 0 ${bottom}px 0)` : "";
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  // eased so most of the shrink happens early and the last stretch settles
  const e = t * t * (3 - 2 * t);
  return (
    <>
    {/**
     * A ground for the mark once the page moves under it.
     *
     * The mark is fixed and the chapters scroll, so on a phone every paragraph
     * passed straight through the wordmark and the two printed over each
     * other. Inverting it only made the collision legible, not absent. This
     * is the band an app puts under its title bar: the page's own black,
     * fading out below the mark, arriving with the scroll so the first screen
     * keeps the shelf clear up to the top edge.
     */}
    <div
      ref={band}
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-0 z-[55] bg-gradient-to-b from-ink via-ink/85 to-transparent"
      style={{ height: "calc(var(--safe-top) + 16px + var(--mark-min) + 28px)", opacity: t }}
    />
    <div
      aria-hidden
      /**
       * No opacity on this wrapper, ever.
       *
       * The mark inverts against what is behind it — white over the page's
       * black, black over the white of a button passing underneath. Difference
       * blending only does that at full strength: at 92% the subtraction is
       * partial and both states come out grey, which is the muddle it was in.
       * Dimming for the gate is done on this same class in CSS, where it is a
       * deliberate, temporary state rather than a permanent tax.
       */
      className="landing-dims pointer-events-none fixed left-1/2 z-[60] -translate-x-1/2 mix-blend-difference"
      /**
       * Below the notch, not under it.
       *
       * Installed to a home screen this page runs edge to edge — that is the
       * point of viewport-fit=cover and the translucent status bar — so a mark
       * pinned to `top: 16px` ends up behind the dynamic island. The safe-area
       * inset is zero in a browser tab and the height of the island in the
       * installed app, which is exactly the difference that needs measuring.
       */
      style={{ top: "calc(var(--safe-top) + 16px)" }}
    >
      {/**
       * Inverted against whatever it is over — the blend is on the fixed
       * wrapper, not the image: a fixed element is its own stacking context,
       * and an image blending inside it only ever met the empty wrapper.
       *
       * `difference` subtracts what is underneath, so the mark is white on the
       * black of the page and turns into the negative of a sleeve as one
       * passes behind it — which is the one moment this page has where the
       * artwork and the name are the same object. It also solves the problem
       * the drop shadow was solving badly: a white wordmark over a pale cover
       * used to disappear, and now it cannot, because it is defined by
       * contrast rather than by lying on top.
       */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo.svg"
        alt="Rackr Club"
        className="w-auto transition-[height] duration-slow ease-out"
        style={{ height: `calc(var(--mark-max) - (var(--mark-max) - var(--mark-min)) * ${e})` }}
      />
    </div>
    </>
  );
}

/**
 * The desktop corners: the claim and the way in. Over a light sheet they turn
 * to ink, as the wordmark does by itself.
 */
function Corner({ children }: { children: React.ReactNode }) {
  const light = useOverLight("calc(var(--safe-top) + 32px)");
  return (
    <header
      data-light={light || undefined}
      className="land-corner landing-dims pointer-events-none fixed inset-x-0 top-0 z-[60] hidden items-start justify-between px-5 sm:flex sm:px-8"
      style={{ paddingTop: "calc(var(--safe-top) + 24px)" }}
    >
      {children}
    </header>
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
