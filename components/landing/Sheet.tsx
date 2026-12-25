"use client";

import { useEffect, useRef, useState } from "react";
import { RevealLines } from "./Reveal";
import { windowY } from "./useOverLight";

/**
 * The light sheets (108's `section-light`): paper laid over the black, 8px in
 * from the window (4 on a phone) and rounded 20, so their top corners cut the
 * dark as they arrive — on a phone they read as iOS sheets stacking up.
 *
 * `data-land-light` tells the fixed wordmark to swap its dark band for a pale
 * one while it is over one (see StickyMark). An anchor lands the sheet below
 * the mark and the corners (`--land-head`), and its meta row fades while it
 * scrolls through that band, so the two never print over each other.
 */
export function LightSheet({
  id,
  meta,
  title,
  children,
}: {
  id: string;
  meta: [string, string, string];
  title: [string, string];
  children: React.ReactNode;
}) {
  const row = useRef<HTMLDivElement>(null);
  const under = useUnderHead(row);
  return (
    <section
      id={id}
      data-land-light
      aria-labelledby={`${id}-title`}
      className="relative z-[2] mx-[var(--land-frame)] scroll-mt-[var(--land-head)] rounded-section bg-paper pb-[var(--land-s-md)] pt-[var(--land-s-xs)] text-ink"
    >
      {/* the black band's pale twin: it travels with the sheet, so it begins
          exactly where the sheet does and the band stops at the same edge.
          Paper solid behind the wordmark, then fading out; it takes no room */}
      <div aria-hidden className="pointer-events-none sticky top-0 z-30 -mb-[var(--land-veil)] h-[var(--land-veil)] rounded-t-section bg-[linear-gradient(to_bottom,rgb(var(--paper-rgb))_0%,rgb(var(--paper-rgb))_55%,rgb(var(--paper-rgb)/0.8)_72%,rgb(var(--paper-rgb)/0))]" />
      <div
        ref={row}
        className={`land-pad mono flex justify-between gap-4 text-sub uppercase tracking-[0.04em] text-[var(--land-muted-ink)] transition-opacity duration-base motion-reduce:transition-none ${
          under ? "opacity-0" : ""
        }`}
      >
        <span>{meta[0]}</span>
        <span className="hidden md:inline">{meta[1]}</span>
        <span>{meta[2]}</span>
      </div>
      <div className="land-pad pb-[var(--land-s-sm)] pt-[var(--land-s-lg)]">
        <RevealLines
          id={`${id}-title`}
          className="text-land-h2"
          lines={[{ text: title[0] }, { text: title[1], className: "text-[var(--land-muted-ink)]" }]}
        />
      </div>
      <div className="land-pad">{children}</div>
    </section>
  );
}

/** the row of pills under a sheet's grid */
export function SheetPills({ children }: { children: React.ReactNode }) {
  return <div className="mt-[var(--land-s-sm)] flex flex-wrap gap-2">{children}</div>;
}

/** a pill under a sheet's grid: the honest «View all» */
export function SheetPill({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      className="pressable inline-flex h-12 items-center rounded-full bg-[var(--land-sheet-2)] px-5 text-body text-ink transition-colors duration-base ease-out hover:bg-[var(--land-sheet-3)]"
    >
      {children}
    </a>
  );
}

/** whether an element is in the band at the top of the window the mark and the corners take */
function useUnderHead(ref: React.RefObject<HTMLElement | null>) {
  const [under, setUnder] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let io: IntersectionObserver | null = null;
    let height = 0;
    const build = () => {
      if (window.innerHeight === height) return;
      height = window.innerHeight;
      io?.disconnect();
      // a few px short of the band, so a sheet an anchor just landed shows its row
      const head = windowY("var(--land-head)") - 4;
      io = new IntersectionObserver(([en]) => setUnder(en.isIntersecting), {
        rootMargin: `0px 0px -${Math.max(0, height - head)}px 0px`,
      });
      io.observe(el);
    };
    build();
    window.addEventListener("resize", build);
    return () => {
      window.removeEventListener("resize", build);
      io?.disconnect();
    };
  }, [ref]);
  return under;
}

/**
 * A card with two states (108's template cards). Hover with a mouse, or the
 * keyboard's focus, previews the second state; a tap, a click that is not
 * the mouse's, or Enter or Space presses it — only that is announced as
 * pressed, and leaving the card never undoes it. On a touch screen the hint
 * says «Toca»; a card without a hint has two dots inside the picture instead.
 *
 * The picture is drawn beside the button, not inside it (a button holds only
 * a line of text): the button lies over it, transparent, and carries the
 * name, the state and the focus ring. `media` draws either state; `tags`
 * arrive one by one, 60ms apart, over its top-left corner. In a row that
 * scrolls sideways, focus brings the card into view.
 */
export function SheetCard({
  id,
  media,
  mediaClassName,
  title,
  detail,
  hint,
  hintOn = "Ver",
  tags,
  badge,
  label,
}: {
  id?: string;
  media: (on: boolean) => React.ReactNode;
  mediaClassName: string;
  title: string;
  detail: string;
  hint?: string;
  hintOn?: string;
  tags?: string[];
  badge?: string;
  label: string;
}) {
  const [on, setOn] = useState(false);
  const [preview, setPreview] = useState(false);
  const shown = on || preview;
  // what last pressed the button: a mouse's click is hover's business
  const pressedBy = useRef("");

  return (
    <div
      id={id}
      className="group scroll-mt-[var(--land-head)]"
      onPointerEnter={(e) => e.pointerType === "mouse" && setPreview(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setPreview(false)}
    >
      <div className="relative">
        <div
          className={`relative overflow-hidden rounded-section transition-transform duration-[400ms] ease-[var(--ease-smooth)] group-active:scale-[0.99] motion-reduce:transition-none motion-reduce:group-active:scale-100 ${mediaClassName}`}
        >
          <div aria-hidden className="absolute inset-0">
            {media(shown)}
          </div>
          {badge && (
            <span
              aria-hidden
              className="mono absolute left-3 top-3 z-10 rounded-full bg-paper px-2.5 py-1 text-sub uppercase leading-none tracking-[0.04em] text-ink"
            >
              {badge}
            </span>
          )}
          {tags && (
            <span aria-hidden className="absolute left-3 top-3 z-10 flex flex-wrap gap-1">
              {tags.map((t, i) => (
                <span
                  key={t}
                  style={{ transitionDelay: shown ? `${i * 60}ms` : "0ms" }}
                  className={`mono rounded-full bg-paper px-2.5 py-1 text-sub uppercase leading-none tracking-[0.02em] text-ink transition-[opacity,transform] duration-base ease-out motion-reduce:translate-y-0 motion-reduce:transition-none ${
                    shown ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"
                  }`}
                >
                  {t}
                </span>
              ))}
            </span>
          )}
          {/* on a touch screen, where no hint says «Toca»: there is a second
              picture, and which one is up; top right, the corner no sample
              button and no music pill ever reaches. Never beside a hint: in
              the sideways row two dots under three cards read as a broken
              carousel */}
          {!hint && (
            <span
              aria-hidden
              className="absolute right-3 top-3 z-10 flex gap-1.5 rounded-full bg-paper px-2 py-1.5 [@media(hover:hover)_and_(pointer:fine)]:hidden"
            >
              {[false, true].map((s) => (
                <span
                  key={String(s)}
                  className={`h-1.5 w-1.5 rounded-full transition-colors duration-base motion-reduce:transition-none ${
                    shown === s ? "bg-ink" : "bg-ink/30"
                  }`}
                />
              ))}
            </span>
          )}
        </div>
        <button
          type="button"
          aria-pressed={on}
          aria-label={label}
          onPointerDown={(e) => {
            pressedBy.current = e.pointerType;
          }}
          onClick={() => {
            if (pressedBy.current !== "mouse") setOn((v) => !v);
            pressedBy.current = "";
          }}
          onFocus={(e) => {
            if (!e.currentTarget.matches(":focus-visible")) return;
            setPreview(true);
            if (e.currentTarget.closest(".land-rail")) {
              e.currentTarget.scrollIntoView({ inline: "start", block: "nearest" });
            }
          }}
          onBlur={() => setPreview(false)}
          className="absolute inset-0 z-20 cursor-default rounded-section"
        />
      </div>

      <div className="mt-3 flex items-start justify-between gap-4 text-body">
        <div className="min-w-0">
          <p className="truncate text-ink">{title}</p>
          <p className="text-[var(--land-muted-ink)]">{detail}</p>
        </div>
        {hint && (
          // a mouse reads «01» and then «Ver»; a finger is told to tap, then «01»
          <span aria-hidden className="mono relative h-[1.45em] shrink-0 overflow-hidden text-right text-ink">
            <span
              className={`block transition-transform duration-[450ms] ease-[var(--ease-smooth)] motion-reduce:transition-none ${
                shown ? "-translate-y-1/2" : ""
              }`}
            >
              <span className="block [@media(hover:hover)_and_(pointer:fine)]:hidden">Toca</span>
              <span className="block">{hint}</span>
              <span className="hidden [@media(hover:hover)_and_(pointer:fine)]:block">{hintOn}</span>
            </span>
          </span>
        )}
      </div>
    </div>
  );
}
