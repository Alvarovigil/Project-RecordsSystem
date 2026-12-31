"use client";

import { useEffect, useRef, useState } from "react";
import RetryImg from "@/components/ui/RetryImg";
import Barcode from "./Barcode";
import { Example } from "./Chapter";
import { Face } from "./Face";
import { OWNED, RECORDS, THREAD, racksWith, src, type RecordId } from "./sample";

/**
 * Los cuatro dibujos de «Cómo funciona».
 *
 * Cada uno se construye con `--b` (0 a 1) y marca con `data-slot` dónde se
 * posa el disco del hilo; su propia portada en ese hueco (`.st-kept`) aparece
 * al posarse. Miden en `cqw`/`cqh` de su caja, así que el mismo dibujo vale
 * apaisado y de pie. Solo se tocan cuando se está parado en su paso (`live`).
 */
type StageProps = { live: boolean; finish: () => void };

const thread = RECORDS[THREAD];
const cover = (id: RecordId) => src(RECORDS[id].cover);
const sleeve = "aspect-square w-full rounded-sleeve object-cover";

/* ───────────────────────────────────────────────────────────── 1 · Añade */

/** la contraportada en el visor, la línea que lee el código, y su hueco en tu colección */
export function StageAdd() {
  return (
    <div className="st st-add">
      <div className="st-scan">
        <div className="st-finder">
          <span data-slot="0a" className="absolute inset-[9%]" />
          <Barcode className="st-back" />
          <RetryImg src={cover(THREAD)} alt="" className="st-ghost" />
          <span className="st-beam" />
          {["left-0 top-0 border-l-2 border-t-2", "right-0 top-0 border-r-2 border-t-2", "bottom-0 left-0 border-b-2 border-l-2", "bottom-0 right-0 border-b-2 border-r-2"].map((c) => (
            <span key={c} className={`absolute h-5 w-5 border-ink ${c}`} />
          ))}
        </div>
        <p className="st-read text-sub">
          <span className="st-before text-[var(--chapter-muted)]">Leyendo el código…</span>
          <span className="st-after">
            {thread.title} <span className="text-[var(--chapter-muted)]">{thread.artist}</span>
          </span>
        </p>
      </div>

      <div>
        <p className="mb-2.5 flex items-baseline justify-between text-sub">
          Tu colección <Example />
        </p>
        <div className="st-home">
          {OWNED.map((r) =>
            r === THREAD ? (
              <span key={r} data-slot="0b" className="st-hole">
                <RetryImg src={cover(r)} alt="" className={`${sleeve} st-kept`} />
              </span>
            ) : (
              <RetryImg key={r} src={cover(r)} alt="" className={sleeve} />
            ),
          )}
        </div>
      </div>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────── 2 · Ordena */

const LOOSE: RecordId[] = ["demon", THREAD, "motomami", "etta", "querer"];
const RACK: RecordId[] = [THREAD, "etta", "querer", "demon"];

/** tus discos arriba y un rack debajo: se llena solo, y luego se toca para poner o quitar */
export function StageSort({ live, finish }: StageProps) {
  const [rack, setRack] = useState(RACK);
  useEffect(() => {
    if (!live) setRack(RACK);
  }, [live]);

  const toggle = (id: RecordId) => {
    finish();
    setRack((r) => (r.includes(id) ? r.filter((x) => x !== id) : [...r, id]));
  };

  return (
    <div className="st st-sort">
      <div className="ord">
        <p className="ord-top flex items-baseline justify-between text-sub">
          Tu colección <Example />
        </p>
        <div className="ord-rack">
          <p className="flex items-baseline justify-between gap-3 text-sub">
            <span className="font-medium">Sobremesa</span>
            <span className="text-[var(--chapter-muted)]">Toca una portada</span>
          </p>
        </div>
        {LOOSE.map((id, i) => (
          <span key={id} aria-hidden className="ord-gap" style={{ "--c": i, "--r": 1 } as React.CSSProperties} />
        ))}
        {/* en la colección se quedan siempre: a un rack va el mismo disco, no se mueve */}
        {LOOSE.map((id, i) => (
          <span key={`base-${id}`} aria-hidden className={`ord-at ord-base ${rack.includes(id) ? "ord-in" : ""}`} style={{ "--c": i, "--r": 0 } as React.CSSProperties}>
            <RetryImg src={cover(id)} alt="" className={sleeve} />
          </span>
        ))}
        <span data-slot="1a" className="ord-at" style={{ "--c": LOOSE.indexOf(THREAD), "--r": 0 } as React.CSSProperties} />
        <span data-slot="1b" className="ord-at" style={{ "--c": 0, "--r": 1 } as React.CSSProperties} />
        {LOOSE.map((id, i) => {
          const at = rack.indexOf(id);
          return (
            <button
              key={id}
              type="button"
              tabIndex={live ? undefined : -1}
              aria-pressed={at >= 0}
              aria-label={`${RECORDS[id].title}, en el rack Sobremesa`}
              onClick={() => toggle(id)}
              className={`ord-piece ${id === THREAD ? "st-kept" : ""}`}
              style={{ "--c0": i, "--c": at >= 0 ? at : i, "--r": at >= 0 ? 1 : 0 } as React.CSSProperties}
            >
              <RetryImg src={cover(id)} alt="" className={sleeve} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────────────── 3 · Comparte */

const SHARE: { name: string; title: string; link: string; note: string; records: RecordId[]; reply: string }[] = [
  { name: "Colección", title: "Mi colección", link: "rackr.club/u/tu", note: "Todos mis discos, aquí", records: ["hotel", "zeppelin", "demon", "arms"], reply: "¡Tienes el de Gorillaz!" },
  { name: "Rack", title: "Sobremesa", link: "rackr.club/u/tu/sobremesa", note: "Para el domingo", records: RACK, reply: "¡Yo también tengo Rumours!" },
  { name: "Deseos", title: "Mis deseos", link: "rackr.club/deseos", note: "Por si no sabes qué regalarme", records: ["currents", "lux", "dune", "fotos"], reply: "Ya sé cuál te cae" },
];

/** lo que se comparte, su enlace, y cómo llega */
export function StageShare({ live, finish }: StageProps) {
  const [pick, setPick] = useState(1);
  useEffect(() => {
    if (!live) setPick(1);
  }, [live]);
  const s = SHARE[pick];

  return (
    <div className="st st-share">
      <div className="st-give">
        <div role="group" aria-label="Qué compartir" className="flex gap-1.5">
          {SHARE.map((o, i) => (
            <button
              key={o.name}
              type="button"
              tabIndex={live ? undefined : -1}
              aria-pressed={i === pick}
              onClick={() => {
                finish();
                setPick(i);
              }}
              className={`pressable hit-y h-9 rounded-full px-3.5 text-sub transition-colors duration-base ${
                i === pick ? "bg-ink text-paper" : "bg-[var(--land-sheet-2)] text-ink hover:bg-[var(--land-sheet-3)]"
              }`}
            >
              {o.name}
            </button>
          ))}
        </div>
        <div className="st-card">
          <Mosaic key={pick} records={s.records} slot="2a" />
          <p className="mt-2.5 truncate text-sub font-medium">{s.title}</p>
        </div>
      </div>

      <div className="st-chat">
        <Example className="self-end max-md:hidden" />
        <div className="st-mine">
          <div className="w-[30%] shrink-0">
            <Mosaic key={pick} records={s.records} slot="2b" kept />
          </div>
          <div className="min-w-0">
            <p className="text-sub font-medium">{s.note}</p>
            <p className="mt-1 break-words text-caption leading-snug text-paper/70">{s.link}</p>
          </div>
        </div>
        <div className="st-reply">
          <Face initials="TV" />
          <p key={pick} className="hop-in rounded-[1.125rem] rounded-bl-sm bg-[var(--land-sheet-2)] px-3.5 py-2 text-sub">
            {s.reply}
          </p>
        </div>
      </div>
    </div>
  );
}

function Mosaic({ records, slot, kept }: { records: RecordId[]; slot: string; kept?: boolean }) {
  return (
    <div className={`grid grid-cols-2 gap-1 ${kept ? "st-got" : ""}`}>
      {records.map((r, i) => (
        <span key={r} data-slot={i === 0 ? slot : undefined}>
          <RetryImg src={cover(r)} alt="" className={`${sleeve} ${i === 0 && kept ? "st-kept" : i === 0 ? "st-sent" : ""}`} />
        </span>
      ))}
    </div>
  );
}

/* ────────────────────────────────────────────────────────── 4 · Descubre */

/** «Racks donde está», para probarlo: tocar una portada lleva a ese disco */
export function StageDiscover({ live, finish }: StageProps) {
  const [now, setNow] = useState<RecordId>(THREAD);
  const [wanted, setWanted] = useState<RecordId[]>([]);
  const big = useRef<HTMLImageElement>(null);
  const record = RECORDS[now];
  const mine = OWNED.includes(now);
  const want = wanted.includes(now);

  useEffect(() => {
    if (!live) setNow(THREAD);
  }, [live]);

  /** la portada tocada vuela hasta el sitio de la grande */
  const go = (id: RecordId, from: Element) => {
    finish();
    const el = big.current;
    setNow(id);
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const a = from.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    el.animate(
      [
        { transformOrigin: "0 0", transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width})` },
        { transformOrigin: "0 0", transform: "none" },
      ],
      { duration: 520, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  };

  return (
    <div className="st st-find">
      <div className="st-big">
        <span data-slot="3a" className="st-big-sleeve">
          <RetryImg ref={big} src={cover(now)} alt="" className={`${sleeve} relative z-10`} />
        </span>
        <div className="min-w-0 flex-1" aria-live="polite">
          <p className="truncate text-body font-medium">{record.title}</p>
          <p className="truncate text-sub text-[var(--chapter-muted)]">{record.artist}</p>
          {mine ? (
            <p className="mt-2 flex h-8 items-center text-sub text-[var(--chapter-muted)]">Lo tienes</p>
          ) : (
            <button
              type="button"
              tabIndex={live ? undefined : -1}
              aria-pressed={want}
              onClick={() => setWanted((w) => (want ? w.filter((x) => x !== now) : [...w, now]))}
              className={`pressable hit-y mt-2 h-8 rounded-full px-3.5 text-sub transition-colors duration-base ${want ? "bg-[var(--land-sheet-2)] text-ink" : "bg-ink text-paper"}`}
            >
              {want ? "En tus deseos" : "Lo quiero"}
            </button>
          )}
        </div>
      </div>

      <div className="min-w-0 flex-1">
        <p className="mb-2 flex items-baseline justify-between text-sub">
          Racks donde está <Example />
        </p>
        <ul>
          {racksWith(now).map((rack, i) => (
            <li key={rack.title} className="st-row" style={{ "--i": i } as React.CSSProperties}>
              <p className="st-row-name text-sub">
                <span className="truncate">{rack.title}</span>
                <span className="shrink-0 text-[var(--chapter-muted)]">{rack.owner.split(" ")[0]}</span>
              </p>
              <div className="st-row-covers">
                {rack.records
                  .filter((r) => r !== now)
                  .map((r) => (
                    <button
                      key={r}
                      type="button"
                      tabIndex={live ? undefined : -1}
                      aria-label={`Ir a ${RECORDS[r].title}, de ${RECORDS[r].artist}`}
                      onClick={(e) => go(r, e.currentTarget)}
                      className="hop-cover pressable block rounded-sleeve"
                    >
                      <RetryImg src={cover(r)} alt="" className={sleeve} />
                    </button>
                  ))}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
