"use client";

import { countryLabel } from "@/lib/doors";
import { useEffect, useRef, useState } from "react";
import { loadSpecs } from "@/lib/specs-client";
import { AnimatePresence, motion } from "framer-motion";
import Card from "@/components/ui/Card";
import { formatWords } from "@/lib/format-words";
import ErrorBoundary from "@/components/ui/ErrorBoundary";
import type { RecordSpecs } from "@/lib/types";
import { discFor } from "@/lib/vinyl/find";
import { discsInSpanish, discsOf, inSpanish, listed, supposed, PLAIN, saysColor, UNKNOWN } from "@/lib/vinyl/pressing";

/**
 * The shelf talker: everything about *this pressing* rather than about the
 * album.
 *
 * A record sheet already answers "what is this record" — cover, artist, year,
 * tracklist. This answers the other question, the one people actually ask in a
 * shop while holding the sleeve: which pressing is it, who cut it, what is
 * stamped in the run-out, is it worth anything. Two different questions, and
 * only one of them is asked every time — which is why it is folded away behind
 * a line you press.
 *
 * **It is one list, in one card.** It went the other way first — a block per
 * subject, chips, tiles, a gallery of the object — and stacking four shapes
 * made the sheet read as a second record screen rather than as the footnote it
 * is. Cut back to the eight lines somebody would actually look for, one list is
 * the honest shape: short enough to take in at a glance, and it stops
 * competing with the record above it.
 *
 * It loads when it opens, never before. The data is a request to somebody
 * else's API, and spending it on every record somebody merely glances at would
 * burn the rate limit for the whole application on curiosity nobody had.
 */
export default function RecordSpecsCard({
  discogsId,
  album = false,
  open: controlledOpen,
  onOpenChange,
}: {
  discogsId: number | null;
  /** el álbum, no esta edición: la ficha es la de su vinilo */
  album?: boolean;
  /** the shelf drives it, because opening it rearranges the column around it */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [ownOpen, setOwnOpen] = useState(false);
  const open = controlledOpen ?? ownOpen;
  const setOpen = (v: boolean) => (onOpenChange ? onOpenChange(v) : setOwnOpen(v));



  // Without a Discogs id there is no pressing to describe — the record was
  // typed in by hand. Nothing to open, so nothing to offer.
  if (!discogsId) return null;

  return (
    <section>
      {/* The trigger is a card too, not a rule between cards. On a screen
          built out of one repeated shape, the row that opts out of it is the
          one that looks broken. */}
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="pressable flex w-full items-center justify-between gap-3 rounded-lg bg-fill-subtle px-5 py-4 text-left"
      >
        <span className="text-body text-paper">Ficha técnica</span>
        <span className="flex items-center gap-2">
          <span className="label text-content-faint">
            {open ? "Cerrar" : "Ver"}
          </span>
          <svg
            width="11"
            height="11"
            viewBox="0 0 12 12"
            fill="none"
            aria-hidden
            className={`text-content-faint transition-transform duration-base ease-out ${
              open ? "rotate-180" : ""
            }`}
          >
            <path
              d="M2.5 4.5 L6 8 L9.5 4.5"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            /* height, not opacity: the card pushes what follows down rather
               than appearing over it, because it is part of the page and not a
               layer above it */
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="mt-2.5">
              <RecordSpecsContent discogsId={discogsId} album={album} open={open} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}


/**
 * The sheet itself, without the line that opens it.
 *
 * Split out because the two places this appears disagree about where the
 * content goes: on a phone it belongs in the flow of the record screen, and on
 * the shelf it belongs over the sleeve, in a scroller of its own. Only the
 * trigger differs, so only the trigger is duplicated.
 */
export function RecordSpecsContent({
  discogsId,
  album = false,
  open,
}: {
  discogsId: number | null;
  album?: boolean;
  open: boolean;
}) {
  const [specs, setSpecs] = useState<RecordSpecs | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error" | "limit">("idle");

  /**
   * Which record we have already asked about.
   *
   * A ref rather than the state above, because the state is what changes when
   * the request starts — and an effect that both sets state and depends on it
   * tears its own fetch down: React runs the cleanup as soon as the deps
   * change, the `alive` flag flips, and the answer arrives to a handler that
   * has been told to ignore it. The card sat on its skeleton forever with a
   * perfectly good 200 in the network panel.
   */
  const asked = useRef<number | null>(null);

  // a different record under the same card: forget what the last one said
  useEffect(() => {
    setSpecs(null);
    setState("idle");
    asked.current = null;
  }, [discogsId]);

  useEffect(() => {
    if (!open || !discogsId || asked.current === discogsId) return;
    asked.current = discogsId;
    let alive = true;
    setState("loading");
    // la misma respuesta que ya pidió la chapa del aniversario (lib/specs-client)
    void loadSpecs(discogsId, album).then((answer) => {
      if (!alive) return;
      if ("specs" in answer) {
        setSpecs(answer.specs);
        setState("idle");
        return;
      }
      // let a failure be retried by closing and opening again
      asked.current = null;
      setState(answer.error);
    });
    return () => {
      alive = false;
    };
  }, [open, discogsId, album]);

  return (
    <>
      {state === "loading" && <Skeleton />}

      {state === "limit" && (
        <Block>
          <Note>
            Hay demasiadas consultas ahora mismo. Vuelve a abrirla en un minuto.
          </Note>
        </Block>
      )}
      {state === "error" && (
        <Block>
          <Note>No hemos podido traer la ficha de este disco.</Note>
        </Block>
      )}

      {/* A malformed answer breaks this card, not the record around it: the
          sheet, the shelf and the tab bar used to go with it. */}
      {specs && (
        <ErrorBoundary
          key={discogsId ?? undefined}
          fallback={
            <Block>
              <Note>No hemos podido leer la ficha de este disco.</Note>
            </Block>
          }
        >
          <Specs specs={specs} discogsId={discogsId} album={album} />
        </ErrorBoundary>
      )}
    </>
  );
}

/**
 * One subject per card, with room around it.
 *
 * The separation is what makes this readable at a glance: each block answers
 * one question, so the eye can skip three of them and land on the one it came
 * for. A single bordered box with everything inside would be the table again
 * wearing a different frame.
 *
 * The box itself is the app's card, not a local one — this sheet sits inside a
 * screen made of the same cards, and a block here that disagreed with the
 * tracklist card by two pixels would be the tell.
 */
function Block({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <div className="mb-2.5 last:mb-0">
      <Card title={title}>{children}</Card>
    </div>
  );
}

/**
 * When the sheet could not be fetched, said in the register of a margin note:
 * one card that did not load, not a search that came back thin.
 */
function Note({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="flex items-start gap-2.5 text-sub leading-snug text-content-muted">
      <span aria-hidden className="mt-[3px] shrink-0 text-content-faint">
        <svg width="13" height="13" viewBox="0 0 14 14" fill="none">
          <circle cx="7" cy="7" r="5.6" stroke="currentColor" strokeWidth="1.2" />
          <path d="M7 4v3.6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="7" cy="9.9" r="0.75" fill="currentColor" />
        </svg>
      </span>
      <span className="min-w-0">{children}</span>
    </p>
  );
}

function Skeleton() {
  return (
    <div aria-label="Cargando la ficha">
      <Card>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="flex items-center justify-between gap-5 border-b border-line py-3.5 last:border-b-0"
          >
            <div className="skeleton h-2 w-16 rounded-full" />
            <div className="skeleton h-3 w-24 rounded-full" />
          </div>
        ))}
      </Card>
    </div>
  );
}

/**
 * One fact, as a row.
 *
 * The tiles were the second attempt and the grid was the first, and both had
 * the same problem: they cut the sheet into subjects, so reading it meant
 * changing shape four times. A record's technical sheet is one subject — this
 * pressing — and a list is what one subject looks like. Label left, value
 * right, a hairline between, in the order somebody holding the sleeve would
 * ask: what it is, when, where, who put it out, what it is called on the
 * spine, and then whether anybody else is chasing it.
 */
function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-5 border-b border-line py-3.5 last:border-b-0">
      <dt className="shrink-0 label text-content-faint">{label}</dt>
      <dd className="line-clamp-2 min-w-0 text-right text-body leading-snug text-paper">{value}</dd>
    </div>
  );
}

/**
 * What this sheet says, and what it stopped saying.
 *
 * A release carries about thirty fields and the first version printed most of
 * them. That is the right instinct for an archive and the wrong one here: this
 * is not a database anybody is contributing to, it is a shelf, and the person
 * reading is somebody who buys records rather than catalogues them.
 *
 * So the question for every line is not "is it true" but "would somebody
 * holding this sleeve ever look for it". Almost nothing survives that: gone
 * the run-out groove, the full credits, the edition notes, the pressing plant, the
 * styles, and the barcode you scanned to get here.
 *
 * **Gone too: the photographs of the object.** They were the pleasure of this
 * card and they were also the reason it read as a second record screen — a
 * gallery under a cover, two sets of images about the same sleeve. The sheet
 * is the facts; the pictures belong to the record above it.
 *
 * And **gone: the link out.** Everything worth reading is already here, and a
 * button that hands the reader to somebody else's site is the shelf admitting
 * it is a front end for a catalogue.
 */
function Specs({ specs: s, discogsId, album }: { specs: RecordSpecs; discogsId: number | null; album: boolean }) {
  // the answer comes from outside: a field that is missing is a line that is
  // not printed, never a crash
  // el color va en su propia línea, en español: aquí no se repite en inglés
  const formats = formatWords(
    (Array.isArray(s.formats) ? s.formats : []).map((f) =>
      f.split(", ").filter((piece) => !saysColor(piece)).join(", "),
    ),
  );
  const colour = useColour(s, discogsId, album);
  const num = (n: number | null) =>
    typeof n === "number" ? n.toLocaleString("es-ES", { useGrouping: "always" }) : null;
  /* Lo que se pregunta en una tienda, y en grande: por cuánto sale, cuánta
     gente lo tiene o lo busca, y qué nota le ponen. */
  const figures = [
    typeof s.lowestPrice === "number" && {
      value: `${Math.round(s.lowestPrice)} €`,
      says: s.forSale ? `el más barato de ${num(s.forSale)} a la venta` : "el más barato",
    },
    num(s.have) && { value: num(s.have), says: "lo tienen" },
    num(s.want) && { value: num(s.want), says: "lo buscan" },
    typeof s.rating === "number" &&
      (s.ratingCount ?? 0) >= 5 && {
        value: s.rating.toLocaleString("es-ES", { maximumFractionDigits: 1 }),
        says: `sobre 5, ${num(s.ratingCount)} votos`,
      },
  ].filter((f): f is { value: string; says: string } => Boolean(f));
  const by = (role: string) =>
    (Array.isArray(s.credits) ? s.credits : []).find((c) => c.role === role)?.names.join(", ");

  return (
    <Card title="Esta edición">
      {figures.length > 0 && (
        <div className="figures mb-3 border-b border-line pb-5">
        <dl data-count={figures.length} className="grid gap-x-4 gap-y-5">
          {figures.map((f) => (
            <div key={f.says} className="flex min-w-0 flex-col-reverse justify-end">
              <dt className="mt-1 text-caption leading-snug text-content-muted">{f.says}</dt>
              <dd className="text-title font-medium leading-none text-paper">{f.value}</dd>
            </div>
          ))}
        </dl>
        </div>
      )}
      <dl>
        {formats.length > 0 && <Row label="Formato" value={formats.join(" · ")} />}
        {colour && <Row label="Vinilo" value={colour} />}
        {s.released && <Row label="Publicada" value={releaseDate(String(s.released))} />}
        {s.country && <Row label="País" value={countryLabel(s.country) ?? s.country} />}
        {s.label && <Row label="Sello" value={s.label} />}
        {/* The one specialist field that stays: it is the only thing here that
            identifies one pressing out of forty, which is what you read out to
            a shop before paying original money for a repress. */}
        {s.catno && !/^none$/i.test(s.catno) && (
          <Row label="Referencia" value={<span className="mono">{s.catno}</span>} />
        )}
        {by("Producción") && <Row label="Producción" value={by("Producción")} />}
        {by("Masterizado") && <Row label="Masterizado" value={by("Masterizado")} />}
      </dl>
    </Card>
  );
}

/**
 * De qué color es el disco. Si la edición lo dice, eso; si no lo dice, puede
 * verse en una foto suya, y si tampoco, es negro. Lo mismo que se dibuja
 * asomando de la funda: las dos cosas no se pueden contradecir.
 */
function useColour(s: RecordSpecs, discogsId: number | null, album: boolean): string | null {
  const pressings = s.disc?.pressings ?? [];
  const said = discsOf(pressings).map((d) => d.look);
  const unsaid = pressings.length > 0 && !pressings[0].picture && [PLAIN, UNKNOWN].includes(said[0]);
  const guess = supposed(pressings);
  const [seen, setSeen] = useState<string | null>(null);
  useEffect(() => {
    if ((!unsaid && !guess) || !discogsId) return;
    let alive = true;
    void discFor(discogsId, album).then((d) => alive && setSeen(d ? (guess ? discsInSpanish(d.discs.map((x) => x.look), d.apart === true) : inSpanish(d.discs[0].look)) : null));
    return () => {
      alive = false;
    };
  }, [unsaid, guess, discogsId, album]);
  if (!pressings.length) return null;
  if (pressings[0].picture) return "Con dibujo impreso";
  if (unsaid && seen) return [...new Set([seen, ...said.slice(1).map(inSpanish)])].join(" · ");
  // si van en discos distintos lo dicen las fotos; mientras no contestan, solo los colores
  return seen && guess ? seen : discsInSpanish(said, listed(pressings));
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];
const EN_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * The release date as the catalogue gives it, said in Spanish and never cut.
 *
 * This was `slice(0, 4)`, written for «1977» and «1977-03-04». The catalogue
 * also answers «03 Apr 2026», and four characters of that is «03 A». Read
 * the shapes it actually uses; anything else is shown whole rather than
 * guessed at, because a date that looks odd is better than half a date.
 */
function releaseDate(raw: string): string {
  const v = raw.trim();
  // 1977, 1977-03, 1977-03-04, with 00 for "unknown"
  const iso = v.match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/);
  if (iso) {
    const [, y, m, d] = iso;
    const mi = m ? Number(m) - 1 : -1;
    if (mi < 0 || mi > 11) return y;
    const day = d ? Number(d) : 0;
    return day > 0 ? `${day} ${MONTHS[mi]} ${y}` : `${MONTHS[mi]} ${y}`;
  }
  // 03 Apr 2026, Apr 2026
  const en = v.match(/^(?:(\d{1,2})\s+)?([A-Za-z]{3})[a-z]*\.?\s+(\d{4})$/);
  if (en) {
    const [, d, mon, y] = en;
    const mi = EN_MONTHS.indexOf(mon.toLowerCase());
    if (mi >= 0) return d && Number(d) > 0 ? `${Number(d)} ${MONTHS[mi]} ${y}` : `${MONTHS[mi]} ${y}`;
  }
  return v;
}
