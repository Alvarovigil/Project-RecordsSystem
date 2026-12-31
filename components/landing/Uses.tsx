"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import RetryImg from "@/components/ui/RetryImg";
import Barcode from "./Barcode";
import Chapter, { Example } from "./Chapter";
import Reveal from "./Reveal";
import { RECORDS, THREAD, src, type RecordId } from "./sample";

/**
 * 04 · Para qué te sirve: tres ratos en los que se usa, uno por fila.
 *
 * En la tienda, el escáner avisa de que ya lo tienes; en un cumpleaños, el que
 * apuntaste pasa de tus deseos a tu colección; en casa, dos colecciones se
 * juntan y los repetidos salen una vez. Cada dibujo se mueve solo al llegar, y
 * los dos últimos se pueden repetir con su botón.
 */
export default function Uses() {
  return (
    <section aria-labelledby="para-que" className="land-pad pb-[var(--land-s-sm)] pt-[var(--land-s-md)]">
      <Chapter id="para-que" n="04" name="Para qué te sirve">
        Tres momentos en los que viene bien.
      </Chapter>
      <Shop />
      <Gift />
      <Home />
    </section>
  );
}

function Use({ id, title, text, action, children }: { id?: string; title: string; text: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div id={id} className="grid scroll-mt-[var(--land-head)] items-center gap-6 border-b border-line py-[var(--land-s-sm)] last:border-b-0 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-10">
      <Reveal>
        <h3 className="text-land-h3 max-w-[13em]">{title}</h3>
        <p className="mt-4 max-w-[26rem] text-body text-[var(--land-muted)]">{text}</p>
        {action && <div className="mt-6">{action}</div>}
      </Reveal>
      <div className="relative border border-line p-4 md:p-8">
        <Example className="absolute right-4 top-3.5 md:right-6 md:top-5" />
        {children}
      </div>
    </div>
  );
}

/** el dibujo empieza cuando se ve, y una sola vez */
function useSeen<T extends HTMLElement>(wait: number, then: () => void) {
  const ref = useRef<T>(null);
  const run = useRef(then);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let timer = 0;
    const io = new IntersectionObserver(
      ([en]) => {
        if (!en.isIntersecting) return;
        io.disconnect();
        timer = window.setTimeout(() => run.current(), wait);
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      window.clearTimeout(timer);
    };
  }, [wait]);
  return ref;
}

const pill =
  "pressable h-11 rounded-full bg-surface-pill px-5 text-body text-paper transition-colors duration-base ease-out hover:bg-paper hover:text-ink";

/** dos palabras en el mismo sitio, para que el botón no cambie de ancho */
function Swap({ on, a, b }: { on: boolean; a: string; b: string }) {
  return (
    <span className="grid">
      <span aria-hidden={on} className={`col-start-1 row-start-1 ${on ? "invisible" : ""}`}>{a}</span>
      <span aria-hidden={!on} className={`col-start-1 row-start-1 ${on ? "" : "invisible"}`}>{b}</span>
    </span>
  );
}

/* ─────────────────────────────────────────────────────────── en la tienda */

function Shop() {
  const [on, setOn] = useState(false);
  const ref = useSeen<HTMLDivElement>(700, () => setOn(true));
  const r = RECORDS[THREAD];
  return (
    <Use title="No comprar el mismo disco dos veces." text="En la tienda, escanea el código. Si ya está en tu colección, Rackr te avisa.">
      <div ref={ref} data-on={on || undefined} className="shop">
        <div className="shop-finder">
          <RetryImg src={src(r.cover)} alt="" className="aspect-square w-full rounded-sleeve object-cover" />
          <Barcode className="shop-back" />
          <span className="shop-beam" />
          {["left-0 top-0 border-l-2 border-t-2", "right-0 top-0 border-r-2 border-t-2", "bottom-0 left-0 border-b-2 border-l-2", "bottom-0 right-0 border-b-2 border-r-2"].map((c) => (
            <span key={c} aria-hidden className={`absolute h-6 w-6 border-paper ${c}`} />
          ))}
        </div>
        <div className="shop-says">
          <p className="text-land-quote text-paper">Ya lo tienes</p>
          <p className="mt-1 text-body text-[var(--land-muted)]">
            {r.title}, de {r.artist}
          </p>
        </div>
      </div>
    </Use>
  );
}

/* ───────────────────────────────────────────────────────── un cumpleaños */

const WISHES: RecordId[] = ["lux", "currents", "dune", "fotos"];
const HAVE: RecordId[] = [THREAD, "etta", "demon"];
const GIFT: RecordId = "currents";

function Gift() {
  const [got, setGot] = useState(false);
  const ref = useSeen<HTMLDivElement>(900, () => setGot(true));
  return (
    <Use
      id="proyecta"
      title="Que acierten con tu regalo."
      text="Apunta los discos que quieres y manda el enlace de tu lista. Se abre sin cuenta. Cuando te llegue uno, pasa a tu colección."
      action={
        <button type="button" onClick={() => setGot((v) => !v)} className={pill}>
          <Swap on={got} a="Ya lo tengo" b="Repetir" />
        </button>
      }
    >
      <div
        ref={ref}
        role="img"
        aria-label={got ? "Currents ya está en tu colección" : "Currents está en tu lista de deseos"}
        data-on={got || undefined}
        className="gift"
      >
        <p className="gift-a text-body text-paper">Tus deseos</p>
        <p className="gift-b text-body text-paper">Tu colección</p>
        {[...WISHES, ...HAVE].map((id, i) => {
          const wish = i < WISHES.length;
          const c = wish ? i : i - WISHES.length;
          return (
            <span
              key={id}
              className={`gift-cell ${id === GIFT ? "gift-it" : ""}`}
              style={{ "--c": c, "--r": wish ? 0 : 1 } as React.CSSProperties}
            >
              <RetryImg src={src(RECORDS[id].cover)} alt="" className="aspect-square w-full rounded-sleeve object-cover" />
            </span>
          );
        })}
      </div>
    </Use>
  );
}

/* ───────────────────────────────────────────────────────────────── en casa */

/**
 * Seis discos de cada uno, tres repetidos: al juntarse caen uno encima de otro
 * y quedan nueve. Las cuentas son las de las fundas que se ven. Dónde empieza y
 * acaba cada una, en celdas; el tamaño está en globals.css (`.join`).
 */
const MINE: RecordId[] = [THREAD, "motomami", "etta", "zeppelin", "demon", "hotel"];
const THEIRS: RecordId[] = ["pulp", THREAD, "etta", "lux", "hotel", "estopa"];
const BOTH = MINE.filter((r) => THEIRS.includes(r));
const ALL = [...new Set([...MINE, ...THEIRS])];

const PIECES = [MINE, THEIRS].flatMap((side, s) =>
  side.map((id, i) => {
    const end = ALL.indexOf(id);
    return {
      key: `${s}-${id}`,
      id,
      // el repetido del otro llega debajo y se queda tapado
      under: s === 1 && BOTH.includes(id),
      style: {
        "--i": i,
        "--c0": (i % 3) + s * 3.5,
        "--r0": Math.floor(i / 3),
        "--c1": (end % 5) + 0.75,
        "--r1": Math.floor(end / 5),
      } as React.CSSProperties,
    };
  }),
);

function Home() {
  const [on, setOn] = useState(false);
  const ref = useSeen<HTMLDivElement>(900, () => setOn(true));
  return (
    <Use
      title="Juntar los discos de casa."
      text="Invita a quien vive contigo y tened una sola colección. Los repetidos salen una vez. Si un día la separáis, cada cual se queda con los suyos."
      action={
        <button type="button" onClick={() => setOn((v) => !v)} className={pill}>
          <Swap on={on} a="Juntarlas" b="Separarlas" />
        </button>
      }
    >
      <div
        ref={ref}
        data-on={on || undefined}
        role="img"
        aria-label={on ? `Una sola colección con ${ALL.length} discos` : `Dos colecciones con ${MINE.length} discos cada una`}
        className="join"
      >
        <JoinLabel className="join-a" name="Tú" n={MINE.length} />
        <JoinLabel className="join-b" name="Teo" n={THEIRS.length} />
        <JoinLabel className="join-ab" name="Vuestra colección" n={ALL.length} />
        {PIECES.map((p) => (
          <span key={p.key} className={`join-cell ${p.under ? "" : "z-10"}`} style={p.style}>
            <RetryImg src={src(RECORDS[p.id].cover)} alt="" className="h-full w-full rounded-sleeve object-cover" />
          </span>
        ))}
      </div>
    </Use>
  );
}

function JoinLabel({ name, n, className }: { name: string; n: number; className: string }) {
  return (
    <span className={`join-label text-body text-paper ${className}`}>
      {name} <span className="text-[var(--land-muted)]">{n} discos</span>
    </span>
  );
}
