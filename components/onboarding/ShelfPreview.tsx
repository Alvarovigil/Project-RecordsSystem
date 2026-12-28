"use client";

import dynamic from "next/dynamic";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { largeCover } from "@/lib/cover";
import { keyOf, type StartItem } from "@/lib/starter/plan";
import { refill, type Shelved } from "@/lib/starter/shelf";
import type { Vinyl } from "@/lib/types";
import { PANEL } from "./Entry";

const engine = () => import("@/components/VinylShelf3D");
const VinylShelf3D = dynamic(engine, { ssr: false, loading: () => null });
/** el 3D pesa: se baja un paso antes de que haga falta */
export const fetchShelf = () => void engine();

const HOLD = <div aria-hidden className="h-full w-full" />;

const asVinyl = (r: StartItem): Vinyl => ({
  id: keyOf(r),
  title: r.title,
  artist: r.artist,
  cover: r.cover && largeCover(r.cover),
  palette: ["#888", "#666", "#444", "#222", "#000"],
  year: 0,
  genre: r.genre,
  label: "",
  country: "",
  discogsId: null,
  previewUrl: null,
  tracklist: [],
});

/** los que se ven de primeras: los de delante y, dando la vuelta, los de detrás */
const near = (list: Vinyl[]) => [...new Set([...list.slice(0, 5), ...list.slice(-5)])];

/** Espera a tener las portadas que se van a ver, y entonces sale de la penumbra. */
function Reveal({ list, children }: { list: Vinyl[]; children: React.ReactNode }) {
  const [first] = useState(() => near(list));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let on = true;
    const go = () => on && setReady(true);
    void engine()
      .then((m) => m.warmCovers(first))
      .then(go, go);
    const t = setTimeout(go, 3500);
    return () => {
      on = false;
      clearTimeout(t);
    };
  }, [first]);
  return (
    <motion.div
      className="relative h-full w-full"
      initial={{ opacity: 0 }}
      animate={{ opacity: ready ? 1 : 0 }}
      transition={{ duration: 1, ease: [0.4, 0, 0.2, 1] }}
    >
      {children}
    </motion.div>
  );
}

/** lo que tarda uno en irse del todo, antes de que los demás cierren el hueco */
const SINK_MS = 700;

/**
 * Tu estantería, llenándose.
 *
 * Empieza vacía, con la marca y una frase. Cada disco que se elige sube desde
 * abajo en el centro y los demás se apartan; el que se quita baja, y se
 * cierra el hueco.
 */
export default function ShelfPreview({ mine, onUnavailable }: { mine: StartItem[]; onUnavailable: () => void }) {
  const [shown, setShown] = useState<Shelved[]>(() => refill([], mine));
  const [seen, setSeen] = useState(mine);
  // en el centro, el último que se ha puesto; si se quita, otro de los que quedan
  const [last, setLast] = useState(() => mine.at(-1));
  if (seen !== mine) {
    setSeen(mine);
    const had = new Set(seen.map(keyOf));
    const fresh = mine.findLast((r) => !had.has(keyOf(r)));
    if (fresh) setLast(fresh);
    else if (!last || !mine.some((r) => keyOf(r) === keyOf(last))) {
      const left = shown.filter((s) => mine.some((r) => keyOf(r) === keyOf(s.item)));
      setLast(left[Math.floor(left.length / 2)]?.item);
    }
    setShown(refill(shown, mine));
  }
  const sinking = shown.some((s) => s.gone);
  useEffect(() => {
    if (!sinking) return;
    const t = setTimeout(() => setShown((all) => all.filter((s) => !s.gone)), SINK_MS);
    return () => clearTimeout(t);
  }, [sinking, shown]);

  const list = useMemo(() => shown.map((s) => asVinyl(s.item)), [shown]);
  const at = last && keyOf(last);
  const growing = useMemo(
    () => ({ at, sinking: new Set(shown.filter((s) => s.gone).map((s) => keyOf(s.item))) }),
    [shown, at],
  );
  return (
    <div className="relative h-full w-full">
      <VinylShelf3D
        ambient
        growing={growing}
        inset={-0.7}
        vinilos={list}
        ground={PANEL}
        onOpen={() => {}}
        onUnavailable={onUnavailable}
        fallback={HOLD}
      />
      <div className="pointer-events-none absolute inset-x-8 top-[13%] text-center">
        <AnimatePresence mode="wait" initial={false}>
          {last && (
            <motion.p
              key={keyOf(last)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.5, delay: 0.25 } }}
              exit={{ opacity: 0, transition: { duration: 0.18 } }}
            >
              <span className="block truncate text-display font-medium text-paper">{last.title}</span>
              <span className="mt-1 block truncate text-body text-content-muted">{last.artist}</span>
            </motion.p>
          )}
        </AnimatePresence>
      </div>
      <AnimatePresence>{!last && <Empty key="empty" />}</AnimatePresence>
    </div>
  );
}

/** Nada todavía: la marca, apenas encendida, y lo que va a pasar aquí. */
function Empty() {
  const still = useReducedMotion();
  return (
    <motion.div
      className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.9, delay: 0.3 } }}
      exit={{ opacity: 0, y: still ? 0 : -16, transition: { duration: 0.5, ease: [0.4, 0, 0.2, 1] } }}
    >
      <span className="relative block h-16">
        <span className="rackr-mark block h-full bg-paper/20" />
        {/* una luz que la cruza despacio */}
        <span className="rackr-mark mark-glint absolute inset-0" />
      </span>
      <p className="mt-6 text-body text-content-muted">Añade tu primer vinilo</p>
    </motion.div>
  );
}

/** La misma estantería, llena y pasando sola: lo primero que se ve al llegar. */
export function ShelfLoop({ records, onUnavailable }: { records: StartItem[]; onUnavailable: () => void }) {
  const [list] = useState(() => records.map(asVinyl));
  return (
    <Reveal list={list}>
      <VinylShelf3D
        ambient
        drift={0.5}
        inset={-0.3}
        vinilos={list}
        ground={PANEL}
        onOpen={() => {}}
        onUnavailable={onUnavailable}
        fallback={HOLD}
      />
    </Reveal>
  );
}
