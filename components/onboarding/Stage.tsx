"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
  type Transition,
} from "framer-motion";
import { Disc } from "@/components/record/Disc";
import RetryImg from "@/components/ui/RetryImg";
import { paperInks } from "@/lib/vinyl/paper";
import { PLAIN } from "@/lib/vinyl/pressing";
import { placeOf, type Layout } from "@/lib/starter/stage";
import YouLabel from "./YouLabel";
import ProfilePeek from "./ProfilePeek";
import ShelfPreview, { ShelfLoop } from "./ShelfPreview";
import type { StartItem } from "@/lib/starter/plan";

/** Una funda en blanco: el sitio de un disco que todavía no se ha elegido. */
export const BLANK = "rounded-[3px] bg-paper/[0.05] ring-1 ring-inset ring-paper/[0.08]";

/** la misma portada para media pantalla de ordenador, donde la de una casilla se ve blanda */
export const sharp = (src: string) => src.replace("400x400bb", "800x800bb");
/** bajarla antes de que haga falta, al tamaño en que se va a ver */
export const fetchCover = (src?: string | null) => {
  if (src) new Image().src = window.matchMedia("(min-width: 1024px)").matches ? sharp(src) : src;
};

export type Piece = {
  key: string;
  /** una funda, un hueco, un vinilo suelto o el tuyo, con tu nombre en la galleta */
  kind?: "cover" | "blank" | "disc" | "you";
  src?: string | null;
  title?: string;
  artist?: string;
  /** está, pero en segundo plano */
  dim?: boolean;
};

export type Scene = {
  id: string;
  layout: Layout;
  pieces: Piece[];
  /** de dónde sale lo que se añade con la escena ya puesta */
  from?: "pile" | "left" | "place" | "swap";
  /** de quién es el vinilo «you» */
  who?: Who;
  /** lo que se lee en la esquina cuando no se señala nada */
  caption?: { title: string; artist?: string } | null;
  /** la estantería de verdad: llenándose, o pasando sola. Donde no hay 3D, las piezas de siempre */
  shelf?: { mine: StartItem[] } | { loop: StartItem[] };
  /** las piezas, puestas en un perfil: así se ve para qué son */
  profile?: boolean;
  /** el vinilo está fuera de su funda */
  out?: boolean;
};
type Who = { name: string; handle: string; photo: string | null };

/** lo que tarda el montón en recogerse, y con lo que espera el siguiente */
const GATHER = 0.32;
const PILE = 0.13;
const SETTLE: Transition = { type: "spring", duration: 0.7, bounce: 0.14 };

/**
 * Lo que se ve al lado de cada paso: los discos, siempre en movimiento.
 *
 * Al cambiar de paso todo se recoge en un montón y el montón se reparte otra
 * vez, como quien baraja unas fundas. Dentro de un paso responde a lo que se
 * hace: entra lo que se elige, se recoloca lo demás y el vinilo sale o se
 * guarda. En el teléfono es una franja arriba; en un ordenador, media pantalla.
 */
export default function Stage({ scene, className = "", style }: { scene: Scene; className?: string; style?: React.CSSProperties }) {
  const still = useReducedMotion() ?? false;
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // recién llegado a una escena se reparte; después, cada cosa entra a su manera
  const [dealt, setDealt] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setDealt(scene.id), 700);
    return () => clearTimeout(t);
  }, [scene.id]);
  const dealing = dealt !== scene.id;

  // las fundas de delante se mueven más que las del fondo
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const x = useSpring(mx, { stiffness: 60, damping: 18 });
  const y = useSpring(my, { stiffness: 60, damping: 18 });
  useEffect(() => {
    if (still || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const move = (e: PointerEvent) => {
      mx.set(e.clientX / window.innerWidth - 0.5);
      my.set(e.clientY / window.innerHeight - 0.5);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, [mx, my, still]);

  const [over, setOver] = useState<string | null>(null);
  const pointed = scene.pieces.find((p) => p.key === over && p.title);
  const said = pointed ?? (scene.caption === undefined ? scene.pieces.find((p) => p.title && !p.dim) : undefined);
  const caption = said?.title ? { title: said.title, artist: said.artist } : scene.caption;

  const [flat, setFlat] = useState(false);
  const shelf = !flat && size.h > 150 ? scene.shelf : undefined;
  const card = scene.profile && size.h > 400;
  const shown = size.h > 40 && !shelf && !card ? scene.pieces : [];
  // en una tablet la franja es ancha pero también alta: cabe la composición entera
  const band = size.h < 400 && size.w / Math.max(1, size.h) > 1.45;
  const unit = Math.min(size.w, size.h);
  return (
    <div ref={box} aria-hidden data-scrollable="" style={style} className={`pointer-events-none select-none lg:pointer-events-auto lg:overflow-hidden ${className}`}>
      <AnimatePresence custom={scene.id}>
        {shown.map((p, i) => {
          const at = placeOf(scene.layout, i, shown.length, size, { band, out: scene.out });
          if (!at) return null;
          return (
            <Placed
              key={`${scene.id}:${p.key}`}
              scene={scene.id}
              middle={size.h / 2}
              at={at}
              order={i}
              src={p.src && p.kind !== "blank" ? (band ? p.src : sharp(p.src)) : null}
              pile={(unit * PILE) / at.s}
              from={dealing ? "deal" : (scene.from ?? "pile")}
              left={-size.w / 2 - at.s}
              still={still}
              mx={x}
              my={y}
              onOver={(on) => setOver(on ? p.key : null)}
            >
              {p.kind === "you" ? (
                <YouDisc who={scene.who} />
              ) : p.kind === "disc" ? (
                <Disc dress={BARE} spinning={scene.out && !still} />
              ) : p.src && p.kind !== "blank" ? (
                // la que aún no es tuya, apagada; y opaca: la de detrás no se transparenta
                <span className={`block h-full w-full overflow-hidden rounded-[3px] ${p.dim ? "bg-surface" : "bg-surface-raised"}`}>
                  <RetryImg
                    src={band ? p.src : sharp(p.src)}
                    alt=""
                    loading="eager"
                    decoding="sync"
                    draggable={false}
                    className={`h-full w-full object-cover transition-opacity duration-slow ease-out ${p.dim ? "opacity-30" : ""}`}
                  />
                </span>
              ) : (
                <span className={`block h-full w-full ${BLANK}`} />
              )}
            </Placed>
          );
        })}
      </AnimatePresence>

      <AnimatePresence>
        {card && <ProfilePeek key={scene.id} who={scene.who!} pieces={scene.pieces} wait={still ? 0 : GATHER} />}
      </AnimatePresence>

      <AnimatePresence>
        {shelf && (
          <motion.div
            key={"loop" in shelf ? "loop" : "mine"}
            // hasta donde acaba el color de detrás: cortadas antes, se veía la costura
            className="absolute inset-x-0 -bottom-5 top-0 md:-bottom-10 lg:bottom-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.6, delay: still ? 0 : GATHER } }}
            exit={{ opacity: 0, transition: { duration: 0.25 } }}
          >
            {"loop" in shelf ? (
              <ShelfLoop records={shelf.loop} onUnavailable={() => setFlat(true)} />
            ) : (
              <ShelfPreview {...shelf} onUnavailable={() => setFlat(true)} />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="pointer-events-none absolute bottom-7 left-8 hidden max-w-[70%] text-left text-caption lg:block">
        <AnimatePresence mode="wait" initial={false}>
          {caption && !shelf && (
            <motion.p
              key={`${caption.title}·${caption.artist ?? ""}`}
              initial={{ opacity: 0, y: still ? 0 : 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <span className="block truncate text-content">{caption.title}</span>
              {caption.artist && <span className="block truncate text-content-muted">{caption.artist}</span>}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/** si una portada ya se puede pintar de golpe; una que no llega no deja el sitio esperando */
export function useReady(src: string | null) {
  const [done, setDone] = useState<string | null>(null);
  useEffect(() => {
    if (!src) return;
    let on = true;
    const go = () => on && setDone(src);
    const img = new Image();
    img.src = src;
    img.decode().then(go, go);
    const t = setTimeout(go, 5000);
    return () => {
      on = false;
      clearTimeout(t);
    };
  }, [src]);
  return !src || done === src;
}

type At = { x: number; y: number; s: number; z: number; r: number };

function Placed({
  scene,
  middle,
  at,
  order,
  src,
  pile,
  from,
  left,
  still,
  mx,
  my,
  onOver,
  children,
}: {
  scene: string;
  /**
   * El centro, contado desde arriba. En el teléfono la franja mide otra cosa en
   * cada paso: colgando del centro, todo daba un tirón antes de recogerse.
   */
  middle: number;
  at: At;
  order: number;
  /** su portada: hasta que no está lista no entra, o entraría un cuadro negro */
  src: string | null;
  /** lo que encoge para ser una más del montón */
  pile: number;
  from: "deal" | "pile" | "left" | "place" | "swap";
  left: number;
  still: boolean;
  mx: MotionValue<number>;
  my: MotionValue<number>;
  onOver: (on: boolean) => void;
  children: React.ReactNode;
}) {
  const depth = 10 + at.z * 3;
  const px = useTransform(mx, (v) => -v * depth);
  const py = useTransform(my, (v) => -v * depth);
  // un poco girada en el montón: así se ve que hay varias
  const askew = ((order * 37) % 9) - 4;

  const ready = useReady(src);
  const y = middle + at.y;
  const start = still
    ? { opacity: 0, x: at.x, y, scale: 1, rotate: at.r }
    : {
        deal: { opacity: 0, x: 0, y: middle, scale: pile, rotate: askew },
        pile: { opacity: 0, x: at.x * 0.4, y: middle + at.y * 0.4, scale: 0.6, rotate: at.r },
        left: { opacity: 1, x: left, y: middle + at.y * 0.5, scale: 1, rotate: -8 },
        place: { opacity: 0, x: at.x, y, scale: 0.94, rotate: at.r },
        // se posa donde estaba el que se va
        swap: { opacity: 0, x: at.x * 1.06, y: y + at.s * 0.1, scale: 0.88, rotate: askew },
      }[from];
  const wait = still ? 0 : from === "deal" ? GATHER + 0.03 + order * 0.025 : from === "swap" ? 0.14 + order * 0.055 : 0;

  return (
    <motion.div
      className="absolute left-1/2 top-0"
      style={{ width: at.s, height: at.s, marginLeft: -at.s / 2, marginTop: -at.s / 2, zIndex: at.z }}
      onPointerEnter={() => onOver(true)}
      onPointerLeave={() => onOver(false)}
      variants={{
        // otra escena la recoge; en la misma, solo se quita esta
        exit: (now: string) =>
          still
            ? { opacity: 0, transition: { duration: 0.15 } }
            : now !== scene
              ? {
                  x: 0,
                  y: middle,
                  scale: pile,
                  rotate: askew,
                  opacity: 0,
                  transition: { duration: GATHER, ease: [0.6, 0, 0.2, 1], opacity: { delay: GATHER, duration: 0.06 } },
                }
              : { opacity: 0, scale: 0.92, transition: { duration: 0.26, delay: from === "swap" ? order * 0.03 : 0, ease: [0.4, 0, 0.2, 1] } },
      }}
      initial={start}
      animate={ready ? { opacity: 1, x: at.x, y, scale: 1, rotate: at.r } : start}
      exit="exit"
      transition={
        still ? { duration: 0.15 } : { ...SETTLE, delay: wait, opacity: { delay: wait, duration: from === "deal" ? 0.05 : from === "swap" ? 0.4 : 0.25 } }
      }
    >
      <motion.div className="h-full w-full" style={{ x: px, y: py }}>
        <div
          className="stage-float h-full w-full"
          style={{ animationDuration: `${7 + ((order * 13) % 5)}s`, animationDelay: `${-((order * 17) % 7)}s` }}
        >
          {children}
        </div>
      </motion.div>
    </motion.div>
  );
}

const NO_PRINT = { title: "", artist: "", label: null, catno: null, year: null };
/** un vinilo negro, sin nada escrito */
export const BARE = {
  look: PLAIN,
  size: 12 as const,
  print: NO_PRINT,
  inks: paperInks([[214, 205, 186], [40, 38, 36]], null),
  seed: 5,
};

/** Tu vinilo: tu nombre, impreso en la galleta según se escribe, o tu cara. */
export function YouDisc({ who }: { who?: Who }) {
  const still = useReducedMotion();
  return (
    <span className="relative block h-full w-full">
      <Disc dress={BARE} spinning={!still} />
      <span className="disc-body absolute inset-[33.2%]" data-spinning={!still || undefined}>
        <YouLabel name={who?.name.trim() || "Tu nombre"} handle={who?.handle ?? ""} photo={who?.photo ?? null} />
      </span>
      {/* la luz no gira con el disco: cruza la galleta por donde cruza el vinilo */}
      <span aria-hidden className="you-light absolute inset-[33.2%] rounded-full" />
    </span>
  );
}
