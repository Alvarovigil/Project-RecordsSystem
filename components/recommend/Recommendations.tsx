"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Avatar from "@/components/ui/Avatar";
import Button, { Spinner } from "@/components/ui/Button";
import Crate from "@/components/ui/Crate";
import Rail from "@/components/ui/Rail";
import RetryImg from "@/components/ui/RetryImg";
import Tooltip from "@/components/ui/Tooltip";
import { SleeveWithDisc } from "@/components/record/Disc";
import { cleanArtist } from "@/lib/artist";
import { catalogueIdOf } from "@/lib/recommend-text";
import type { Recommendation } from "@/lib/data/types";

export type GiftSound = { sounding: boolean; playing: boolean; loading: boolean; onPlay?: () => void };

/**
 * Lo que te han recomendado, arriba de Actividad.
 *
 * No va en el río: va dirigido a ti. Y no es un trámite que contestar, es un
 * disco que alguien te pasa en la mano, así que se enseña como tal: la funda
 * con su vinilo asomando, la luz de su portada, lo que te dice esa persona, y
 * un botón para escucharlo antes de decidir nada.
 *
 * De uno en uno y de lado, como se pasan los discos: apilados, dos ya
 * empujaban Actividad fuera de la pantalla.
 *
 * Contestar es siempre opcional y nunca se le cuenta a quien lo envió.
 */
export default function Recommendations({
  items,
  coversOf,
  owns,
  soundOf,
  busy,
  onSave,
  onOwned,
  onDismiss,
  menu,
}: {
  items: Recommendation[];
  /** las portadas de un rack, para su cajón */
  coversOf: (listId: string) => string[];
  /** ya está en tu colección */
  owns: (slug: string) => boolean;
  /** cómo se escucha; nada si no hay qué */
  soundOf: (r: Recommendation) => GiftSound | null;
  /** la que se está guardando */
  busy: string | null;
  onSave: (r: Recommendation) => void;
  onOwned: (r: Recommendation) => void;
  onDismiss: (r: Recommendation) => void;
  /** los tres puntos: denunciar, bloquear */
  menu?: (r: Recommendation) => React.ReactNode;
}) {
  const still = useReducedMotion() === true;
  if (items.length === 0) return null;
  const alone = items.length === 1;
  return (
    <section aria-label="Recomendaciones" className="appear mb-10">
      <header className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="text-heading font-medium leading-tight text-paper">Para ti</h2>
        {!alone && (
          <p className="text-sub tabular-nums text-content-faint">{items.length} recomendaciones</p>
        )}
      </header>
      <Shelf alone={alone}>
        <AnimatePresence initial={false} mode="popLayout">
          {items.map((r) => (
            <motion.li
              key={r.id}
              layout={still ? false : "position"}
              initial={{ opacity: 0, scale: still ? 1 : 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: still ? 1 : 0.97, transition: { duration: 0.16 } }}
              transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
              className={`flex shrink-0 snap-start ${alone ? "w-full" : "gift-width"}`}
            >
              <Gift
                r={r}
                covers={r.list ? coversOf(r.list.id) : []}
                owned={Boolean(r.release && owns(r.release.slug))}
                sound={soundOf(r)}
                busy={busy === r.id}
                onSave={() => onSave(r)}
                onOwned={() => onOwned(r)}
                onDismiss={() => onDismiss(r)}
                menu={menu?.(r)}
              />
            </motion.li>
          ))}
        </AnimatePresence>
      </Shelf>
    </section>
  );
}

/** una sola no se pasa: ocupa la columna y no hay carril que arrastrar */
function Shelf({ alone, children }: { alone: boolean; children: React.ReactNode }) {
  if (alone) return <ul className="flex">{children}</ul>;
  return (
    <Rail label="Recomendaciones" className="gift-rail flex gap-3" arrowTop="50%">
      {children}
    </Rail>
  );
}

function Gift({
  r,
  covers,
  owned,
  sound,
  busy,
  onSave,
  onOwned,
  onDismiss,
  menu,
}: {
  r: Recommendation;
  covers: string[];
  owned: boolean;
  sound: GiftSound | null;
  busy: boolean;
  onSave: () => void;
  onOwned: () => void;
  onDismiss: () => void;
  menu?: React.ReactNode;
}) {
  // las que ya no llevan a nada no llegan hasta aquí (ReceivedRecommendations)
  const thing = r.release
    ? { href: `/disco/${r.release.slug}`, title: r.release.title, under: cleanArtist(r.release.artist) }
    : r.list
      ? { href: `/u/${r.list.ownerHandle}/${r.list.slug}`, title: r.list.title, under: `Rack de @${r.list.ownerHandle}` }
      : null;
  if (!thing) return null;
  const light = r.release ? r.release.cover : covers[0];

  return (
    <article className="gift group relative flex w-full flex-col overflow-hidden rounded-lg bg-surface-raised">
      {light && (
        <div aria-hidden className="gift-light pointer-events-none absolute inset-0 overflow-hidden">
          <RetryImg src={light} alt="" className="h-full w-full scale-150 object-cover blur-2xl saturate-150" />
        </div>
      )}
      {/* el canto: una luz de un píxel en vez de un borde dibujado */}
      <span aria-hidden className="pointer-events-none absolute inset-0 rounded-lg ring-1 ring-inset ring-paper/[0.06]" />

      <div className="relative flex flex-1 flex-col p-4 sm:flex-row sm:gap-6 sm:p-5">
          <div className="order-2 my-auto flex justify-center pt-5 sm:order-none sm:my-0 sm:block sm:shrink-0 sm:self-center sm:pt-0">
            {r.release ? (
              <Sleeve r={r.release} href={thing.href} sound={sound} />
            ) : (
              <Link
                href={thing.href}
                tabIndex={-1}
                aria-hidden
                className="pressable block w-[var(--gift-sleeve)] sm:w-[calc(var(--gift-sleeve)*1.14)]"
              >
                <Crate covers={covers.slice(0, 3)} />
              </Link>
            )}
          </div>

        <div className="contents sm:flex sm:min-w-0 sm:flex-1 sm:flex-col">
          <Said r={r} menu={menu} />

          <div className="order-3 pt-5 text-center sm:order-none sm:mt-auto sm:text-left">
            <Link href={thing.href} className="pressable block">
              <span className="line-clamp-2 text-title font-medium text-paper [text-wrap:balance]">{thing.title}</span>
              <span className="mt-1 block truncate text-sub text-content-secondary">{thing.under}</span>
            </Link>
          </div>

          <div className="order-4 mt-4 flex items-center gap-2 sm:order-none [&_.act]:flex-1 [&_.act]:whitespace-nowrap [&_.act]:px-3.5 [&_.act]:text-sub sm:[&_.act]:flex-none [@media(pointer:fine)]:[&_.act]:h-9">
            {owned ? (
              <>
                <p className="flex flex-1 items-center gap-2 text-sub text-content-secondary">
                  <Tick />
                  En tu colección
                </p>
                <Button className="act" variant="quiet" onClick={onDismiss}>
                  Quitar
                </Button>
              </>
            ) : (
              <>
                <Button className="act" variant="primary" loading={busy} onClick={onSave}>
                  {r.release ? "Lo quiero" : "Guardar rack"}
                </Button>
                {r.release && (
                  <Button className="act" variant="quiet" disabled={busy} onClick={onOwned}>
                    Ya lo tengo
                  </Button>
                )}
                <span className="ml-auto shrink-0">
                  <Tooltip label="Descartar">
                    <button
                      type="button"
                      onClick={onDismiss}
                      disabled={busy}
                      aria-label={`Descartar ${thing.title}`}
                      className="pressable hit flex h-11 w-11 items-center justify-center rounded-full text-content-secondary transition-colors hover:bg-fill hover:text-paper disabled:opacity-45 [@media(pointer:fine)]:h-9 [@media(pointer:fine)]:w-9"
                    >
                      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
                        <path d="M3 3 L11 11 M11 3 L3 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                      </svg>
                    </button>
                  </Tooltip>
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

/**
 * Quién te lo pasa y qué te dice, como un mensaje.
 *
 * La nota manda: es lo único de aquí que alguien ha escrito para ti. Sin nota,
 * se dice lo que ha hecho, con menos voz.
 */
function Said({ r, menu }: { r: Recommendation; menu?: React.ReactNode }) {
  return (
    <div className="order-1 sm:order-none">
      <div className="flex items-center gap-2.5">
        <Link href={`/u/${r.from.username}`} className="pressable hit flex min-w-0 flex-1 items-center gap-2.5">
          <Avatar name={r.from.displayName} handle={r.from.username} src={r.from.avatarUrl} size="sm" />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sub font-medium text-paper">{r.from.displayName}</span>
            <span className="block text-caption text-content-secondary">
              te recomienda {r.release ? "un disco" : "un rack"}
            </span>
          </span>
        </Link>
        {menu}
      </div>
      {r.note && (
        <p className="mt-3 whitespace-pre-line break-words text-body leading-relaxed text-paper/90 [text-wrap:pretty]">
          {r.note}
        </p>
      )}
    </div>
  );
}

/** La funda: tocarla abre el disco; el botón lo hace sonar, y entonces sale y gira. */
function Sleeve({
  r,
  href,
  sound,
}: {
  r: NonNullable<Recommendation["release"]>;
  href: string;
  sound: GiftSound | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  /* El vinilo se pregunta al catálogo, y puede haber sesenta recomendaciones en
     el carril: solo por las que se llegan a ver. */
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const eye = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        setSeen(true);
        eye.disconnect();
      },
      { threshold: 0.5 },
    );
    eye.observe(el);
    return () => eye.disconnect();
  }, []);

  const on = Boolean(sound?.sounding && sound.playing);
  const cover = r.cover ?? "/sleeve-vacio.jpg";
  return (
    <div ref={box} className="gift-object relative">
      <SleeveWithDisc
        discogsId={seen ? catalogueIdOf(r.slug) : null}
        cover={cover}
        title={r.title}
        artist={r.artist}
        playing={on}
      >
        <Link href={href} tabIndex={-1} aria-hidden className="block">
          <RetryImg
            src={cover}
            alt=""
            fallback="/sleeve-vacio.jpg"
            className="aspect-square w-full rounded-sleeve object-cover shadow-[0_18px_40px_rgb(0_0_0/0.5)]"
          />
        </Link>
        {sound?.onPlay && (
          <button
            type="button"
            onClick={sound.onPlay}
            aria-label={on ? `Pausar ${r.title}` : `Escuchar ${r.title}`}
            className="pressable hit absolute bottom-2.5 right-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-ink/60 text-paper ring-1 ring-inset ring-paper/15 backdrop-blur-xl transition-colors hover:bg-ink/78"
          >
            {sound.sounding && sound.loading ? (
              <Spinner size={14} />
            ) : on ? (
              <svg width="13" height="13" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
                <rect x="2.6" y="2" width="3" height="10" rx="0.6" />
                <rect x="8.4" y="2" width="3" height="10" rx="0.6" />
              </svg>
            ) : (
              <svg width="13" height="13" viewBox="0 0 14 14" fill="currentColor" className="translate-x-px" aria-hidden>
                <path d="M3 2.2 L12 7 L3 11.8 Z" />
              </svg>
            )}
          </button>
        )}
      </SleeveWithDisc>
    </div>
  );
}

function Tick() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden className="shrink-0">
      <path
        d="M2.5 7.4 L5.6 10.5 L11.5 3.8"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
