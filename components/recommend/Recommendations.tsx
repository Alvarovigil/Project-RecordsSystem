"use client";

import { useEffect, useRef, useState } from "react";
import Link from "@/components/ui/LayerLink";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Avatar from "@/components/ui/Avatar";
import Button, { Spinner } from "@/components/ui/Button";
import Crate from "@/components/ui/Crate";
import RetryImg from "@/components/ui/RetryImg";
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
 * Un montón de cartas: se contesta la de arriba y aparece la de debajo. Así
 * cuatro ocupan lo que una, y Actividad sigue a la vista. «Ver todas» las
 * despliega en columna, para quien quiera elegir y no ir por orden.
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
  const [open, setOpen] = useState(false);
  /** desplegadas, de cinco en cinco: pueden ser sesenta */
  const [many, setMany] = useState(PAGE);
  const section = useRef<HTMLElement>(null);
  const pile = useRef<HTMLUListElement>(null);
  const height = useHeight(pile);
  /** hacia dónde se va la contestada: a la derecha se queda, a la izquierda se descarta */
  const side = useRef(1);
  if (items.length === 0) return null;

  const spread = open && items.length > 1;
  const shown = items.slice(0, spread ? many : DEPTH);
  const flip = () => {
    setOpen(!open);
    setMany(PAGE);
    // recogidas desde abajo, el montón se queda arriba: se vuelve a él
    const top = section.current?.getBoundingClientRect().top ?? 0;
    if (spread && top < 0) section.current?.scrollIntoView({ block: "start", behavior: "instant" });
  };
  const answer = (to: 1 | -1, act: () => void) => () => {
    side.current = to;
    act();
  };
  return (
    <section ref={section} aria-label="Recomendaciones" className="appear mb-10 scroll-mt-4 sm:scroll-mt-20">
      <header className={`mb-2 flex py-2 ${spread ? "gift-head sticky z-10 bg-surface/90 backdrop-blur-md" : ""} items-baseline justify-between gap-4`}>
        <h2 className="text-heading font-medium leading-tight text-paper">Para ti</h2>
        {items.length > 1 && (
          <button
            type="button"
            onClick={flip}
            aria-expanded={spread}
            className="pressable hit text-sub text-content-secondary transition-colors hover:text-paper"
          >
            {spread ? (
              "Apilar"
            ) : (
              <>
                Ver todas <span className="tabular-nums text-content-faint">{items.length}</span>
              </>
            )}
          </button>
        )}
      </header>
      {/* lo de debajo acompaña al montón cuando crece o encoge, en vez de saltar */}
      <motion.div
        initial={false}
        animate={{ height: height ?? "auto" }}
        transition={still ? { duration: 0 } : MOVE}
      >
        <ul
          ref={pile}
          className={spread ? "relative isolate flex flex-col gap-3" : "relative isolate"}
          style={spread ? undefined : { paddingTop: (shown.length - 1) * PEEK }}
        >
          <AnimatePresence initial={false} mode="popLayout" custom={side.current}>
            {shown.map((r, i) => {
              const under = !spread && i > 0;
              return (
                <motion.li
                  key={r.id}
                  layout={still ? false : "position"}
                  custom={side.current}
                  variants={{
                    away: { opacity: 0 },
                    here: { opacity: 1, x: 0, rotate: 0 },
                    gone: (to: number) => ({
                      opacity: 0,
                      ...(still || spread ? {} : { x: to * 72, rotate: to * 2.5 }),
                      transition: { duration: 0.2, ease: MOVE.ease },
                    }),
                  }}
                  initial="away"
                  animate="here"
                  exit="gone"
                  transition={MOVE}
                  // las de debajo solo asoman: ni se pulsan ni se leen
                  inert={under}
                  /* las de debajo miden lo que la de arriba: cada carta ocupa
                     lo suyo, sin huecos por culpa de una nota más larga */
                  className={under ? "absolute inset-x-0 bottom-0 flex min-w-0" : "relative flex min-w-0"}
                  style={{ zIndex: shown.length - i, ...(under ? { top: (shown.length - 1) * PEEK } : {}) }}
                >
                  {/* aparte de la pieza que se recoloca: el encogido sale del
                      borde de arriba, que es el que asoma */}
                  <motion.div
                    initial={false}
                    animate={{ y: under ? -i * PEEK : 0, scale: under ? 1 - i * 0.045 : 1 }}
                    transition={still ? { duration: 0 } : MOVE}
                    className="flex min-w-0 flex-1"
                    style={{ originX: 0.5, originY: 0 }}
                  >
                    <Gift
                      r={r}
                      under={under ? i : 0}
                      covers={r.list ? coversOf(r.list.id) : []}
                      owned={Boolean(r.release && owns(r.release.slug))}
                      sound={soundOf(r)}
                      busy={busy === r.id}
                      onSave={answer(1, () => onSave(r))}
                      onOwned={answer(1, () => onOwned(r))}
                      onDismiss={answer(-1, () => onDismiss(r))}
                      menu={menu?.(r)}
                    />
                  </motion.div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      </motion.div>
      {spread && items.length > many && (
        <div className="mt-4 flex justify-center">
          <Button size="sm" variant="quiet" onClick={() => setMany(many + PAGE)}>
            Ver más
          </Button>
        </div>
      )}
    </section>
  );
}

/** cuántas se ven en el montón, y cuánto asoma cada una por arriba */
const DEPTH = 3;
/** cuántas se añaden cada vez que se despliega */
const PAGE = 5;
const PEEK = 12;
const MOVE = { duration: 0.28, ease: [0.23, 1, 0.32, 1] as [number, number, number, number] };

/** lo que mide el montón, para que su hueco cambie con él */
function useHeight(ref: React.RefObject<HTMLUListElement | null>) {
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  });
  return height;
}

function Gift({
  r,
  under,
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
  /** cuántas tiene encima en el montón: cuanto más abajo, más a oscuras */
  under: number;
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

      <div className="relative w-full p-4 sm:p-5">
        {/* de quién viene, y lo que se hace con la carta: verla más o quitarla */}
        <header className="flex items-center gap-1">
          <Link href={`/u/${r.from.username}`} known={{ profile: r.from }} className="pressable hit mr-auto flex min-w-0 items-center gap-2.5">
            <Avatar name={r.from.displayName} handle={r.from.username} src={r.from.avatarUrl} size="xs" />
            <span className="flex min-w-0 gap-1 text-sub text-content-secondary">
              <span className="truncate font-medium text-paper">{r.from.displayName}</span>
              <span className="shrink-0">te recomienda</span>
            </span>
          </Link>
          {menu}
          <button
            type="button"
            onClick={onDismiss}
            disabled={busy}
            aria-label={`Descartar ${thing.title}`}
            className="pressable hit -mr-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-content-muted transition-colors hover:text-paper disabled:opacity-45"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
              <path d="M3 3 L11 11 M11 3 L3 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        {/* Un solo bloque de texto, pegado al disco y centrado con él: qué es,
            qué te dicen y qué haces. En el teléfono la nota y los botones bajan
            a lo ancho, que al lado de la funda no cabían. */}
        <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 sm:grid-rows-[1fr_auto_1fr] sm:gap-x-6">
          <div className="sm:row-span-3 sm:self-center">
            {r.release ? (
              <Sleeve r={r.release} href={thing.href} sound={sound} />
            ) : (
              <Link href={thing.href} tabIndex={-1} aria-hidden className="gift-object pressable block">
                <Crate covers={covers.slice(0, 3)} />
              </Link>
            )}
          </div>

          <Link href={thing.href} className="pressable block self-center sm:self-end">
            <span className="line-clamp-3 text-title font-medium leading-tight text-paper [text-wrap:balance] sm:line-clamp-2">
              {thing.title}
            </span>
            <span className="mt-1 block truncate text-sub text-content-secondary">{thing.under}</span>
          </Link>

          {r.note && (
            <p className="col-span-2 mt-4 whitespace-pre-line break-words text-sub leading-relaxed text-paper/80 [text-wrap:pretty] sm:col-span-1 sm:col-start-2 sm:row-start-2 sm:mt-3">
              «{r.note}»
            </p>
          )}

          <div className="col-span-2 mt-4 flex items-center gap-2 sm:col-span-1 sm:col-start-2 sm:row-start-3 sm:self-start [&_button]:h-10 [&_button]:flex-1 sm:[&_button]:flex-none [@media(pointer:fine)]:[&_button]:h-8">
            {owned ? (
              // nada que hacer con ella: se quita con la X, como todas
              <p className="flex items-center gap-2 text-sub text-content-secondary">
                <Tick />
                Ya está en tu colección
              </p>
            ) : (
              <>
                <Button size="sm" variant="primary" loading={busy} onClick={onSave}>
                  {r.release ? "Lo quiero" : "Guardar rack"}
                </Button>
                {r.release && (
                  <Button size="sm" variant="quiet" disabled={busy} onClick={onOwned}>
                    Ya lo tengo
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-ink transition-opacity duration-300"
        style={{ opacity: under * 0.22 }}
      />
    </article>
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
  /* El vinilo se pregunta al catálogo, y puede haber sesenta recomendaciones
     desplegadas: solo por las que se llegan a ver. */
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
            className="pressable hit absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-ink/60 text-paper ring-1 ring-inset ring-paper/15 backdrop-blur-xl transition-colors hover:bg-ink/78"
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
