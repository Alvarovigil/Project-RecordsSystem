"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import RetryImg from "@/components/ui/RetryImg";
import Chapter, { Example } from "./Chapter";
import { cover } from "./pieces";
import { RACKS, RECORDS, type RecordId } from "./sample";

/**
 * 05 · La comunidad: una frase enorme que se reescribe sola, con el disco del
 * que habla en medio. Cada cosa que hace alguien cae encima de la anterior.
 *
 * Son los mismos verbos que hay en Actividad: añadir un disco, publicar un
 * rack y guardar el de otra persona. La gente es de muestra, y lo dice.
 *
 * Avanza solo mientras se ve. Se para con su botón, o al elegir a alguien; con
 * el movimiento reducido no avanza hasta que se le pide.
 */
type Moment = { who: string; did: string; what: string; by: string; covers: RecordId[] };

const added = (who: string, id: RecordId): Moment => ({ who, did: "ha añadido", what: RECORDS[id].title, by: RECORDS[id].artist, covers: [id] });
const rack = (who: string, did: string, what: string, by: string): Moment => ({ who, did, what, by, covers: RACKS.find((r) => r.title === what)?.records.slice(0, 4) ?? [] });

const MOMENTS: Moment[] = [
  added("@martalp", "rumours"),
  rack("@nico33", "ha publicado", "Viajes en coche", "Un rack nuevo"),
  added("@inesdub", "currents"),
  rack("@teovidal", "ha guardado", "Cara B", "El rack de @martalp"),
  added("@nico33", "lux"),
  added("@martalp", "etta"),
  rack("@inesdub", "ha publicado", "A todo volumen", "Un rack nuevo"),
  added("@teovidal", "demon"),
];
const PEOPLE = [...new Set(MOMENTS.map((m) => m.who))];

/** los que se ven en el montón */
const PILE = 5;
const TILT = [-7, 5, -2, 9, -10, 3, 7, -5];
const EVERY = 2600;

const moment = (step: number) => MOMENTS[step % MOMENTS.length];

export default function Community() {
  const ref = useRef<HTMLDivElement>(null);
  // empieza con el montón ya hecho, y con el primero encima
  const [step, setStep] = useState(MOMENTS.length);
  const [playing, setPlaying] = useState(true);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const io = new IntersectionObserver(
      ([e]) => {
        setSeen(e.isIntersecting);
        if (reduced) setPlaying(false);
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!playing || !seen) return;
    const t = setInterval(() => setStep((s) => s + 1), EVERY);
    return () => clearInterval(t);
  }, [playing, seen]);

  const now = moment(step);
  const pick = (who: string) => {
    setPlaying(false);
    setStep((s) => {
      let n = s + 1;
      while (moment(n).who !== who) n++;
      return n;
    });
  };

  return (
    <section aria-labelledby="comunidad" className="land-pad pb-[var(--land-s-sm)] pt-[var(--land-s-lg)]">
      <Chapter id="comunidad" n="05" name="La comunidad">
        Sigue a gente y entérate de qué discos añade y qué racks publica.
      </Chapter>

      <div ref={ref} className="com">
        <Example className="com-tag" />
        <p className="sr-only" aria-live={playing ? "off" : "polite"}>
          {`${now.who} ${now.did} ${now.what}. ${now.by}.`}
        </p>
        <div aria-hidden className="com-line">
          <div className="com-who">
            <Slot step={step} className="com-big" of={(m) => m.who} />
            <Slot step={step} className="com-small" of={(m) => m.did} />
          </div>
          <div className="com-pile" onClick={() => setStep((s) => s + 1)}>
            {Array.from({ length: PILE + 1 }, (_, i) => step - PILE + i).map((s) => (
              <Sleeve key={s} step={s} depth={step - s} />
            ))}
          </div>
          <div className="com-what">
            <Slot step={step} className="com-big" of={(m) => m.what} />
            <Slot step={step} className="com-small" of={(m) => m.by} />
          </div>
        </div>

        <div className="com-people">
          {PEOPLE.map((who) => (
            <button key={who} type="button" onClick={() => pick(who)} aria-label={`Ver qué ha hecho ${who}`} data-on={who === now.who || undefined} className="com-person">
              {who}
            </button>
          ))}
          <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pausar" : "Reanudar"} className="com-pause">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden>
              {playing ? <path d="M2.5 1.5h2.2v9H2.5zM7.3 1.5h2.2v9H7.3z" /> : <path d="M3 1.2v9.6L10.6 6z" />}
            </svg>
          </button>
        </div>
      </div>
    </section>
  );
}

/** un hueco de la frase: lo de antes sale por arriba y lo nuevo entra por debajo */
function Slot({ step, className, of }: { step: number; className: string; of: (m: Moment) => ReactNode }) {
  const next = of(moment(step));
  const prev = of(moment(step - 1));
  const same = next === prev;
  return (
    <span className={`com-slot ${className}`}>
      {!same && (
        <span key={`${step}-out`} className="com-out">
          {prev}
        </span>
      )}
      <span key={same ? "same" : step} className={same ? "" : "com-in"}>
        {next}
      </span>
    </span>
  );
}

function Sleeve({ step, depth }: { step: number; depth: number }) {
  const { covers } = moment(step);
  return (
    <span className="com-sleeve" data-gone={depth >= PILE || undefined} style={{ "--r": `${TILT[step % TILT.length]}deg`, "--d": depth, zIndex: step } as React.CSSProperties}>
      <span className={covers.length > 1 ? "grid grid-cols-2" : ""}>
        {covers.map((id) => (
          <RetryImg key={id} src={cover(id)} alt="" className="aspect-square w-full object-cover" />
        ))}
      </span>
    </span>
  );
}
