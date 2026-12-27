"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from "framer-motion";
import RetryImg from "@/components/ui/RetryImg";
import { Check } from "@/components/record/PickTile";
import { haptic } from "@/lib/platform";
import { keyOf, type StartItem } from "@/lib/starter/plan";

export type Answer = "no" | "wish" | "own";

/** Hacia dónde se va cada respuesta: el mismo orden que los botones. */
const EXIT: Record<Answer, { x: string; y: string; rotate: number }> = {
  no: { x: "-150%", y: "8%", rotate: -14 },
  wish: { x: "0%", y: "-130%", rotate: 0 },
  own: { x: "150%", y: "8%", rotate: 14 },
};

const ANSWERS: { key: Answer; label: string; icon: React.ReactNode }[] = [
  {
    key: "no",
    label: "No",
    icon: <path d="M6 6 L16 16 M16 6 L6 16" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />,
  },
  {
    key: "wish",
    label: "Lo quiero",
    icon: (
      <path
        d="M11 18 C5.5 14.2 3 11.4 3 8.3 A4.1 4.1 0 0 1 11 6.6 A4.1 4.1 0 0 1 19 8.3 C19 11.4 16.5 14.2 11 18 Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    ),
  },
  { key: "own", label: "Lo tengo", icon: null },
];

const leaning = ({ offset, velocity }: PanInfo, far: number): Answer | null => {
  const x = offset.x + velocity.x * 0.12;
  const y = offset.y + velocity.y * 0.12;
  if (-y > far && -y > Math.abs(x)) return "wish";
  if (Math.abs(x) > far) return x > 0 ? "own" : "no";
  return null;
};

/**
 * Un disco cada vez, en el centro, y tres respuestas.
 *
 * Se contesta tocando, deslizando hacia el lado de cada botón o con las
 * flechas del teclado.
 */
export default function RecordDeck({ cards, onAnswer }: { cards: StartItem[]; onAnswer: (item: StartItem, a: Answer) => void }) {
  const still = useReducedMotion();
  const [last, setLast] = useState<Answer>("no");
  const [lean, setLean] = useState<Answer | null>(null);
  const top = cards[0];

  const answer = (a: Answer) => {
    if (!top) return;
    haptic("tick");
    setLast(a);
    setLean(null);
    onAnswer(top, a);
  };
  const latest = useRef(answer);
  useEffect(() => {
    latest.current = answer;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
      const a = ({ ArrowLeft: "no", ArrowUp: "wish", ArrowRight: "own" } as const)[e.key as "ArrowLeft"];
      if (!a) return;
      e.preventDefault();
      latest.current(a);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!top) return null;
  return (
    <>
      <div className="relative aspect-square w-[min(64vw,34dvh,320px)] [@media(max-height:700px)]:w-[23dvh]">
        <AnimatePresence initial={false} custom={last}>
          {cards.slice(0, 3).map((c, i) => (
            <motion.div
              key={keyOf(c)}
              custom={last}
              variants={{
                exit: (a: Answer) =>
                  still
                    ? { opacity: 0, transition: { duration: 0 } }
                    : { ...EXIT[a], opacity: 0, zIndex: 5, transition: { duration: 0.32, ease: [0.3, 0.7, 0.4, 1] } },
              }}
              initial={{ opacity: 0, scale: 0.8, y: "14%" }}
              animate={{ opacity: 1 - i * 0.3, scale: 1 - i * 0.07, x: 0, y: `${i * 9}%`, rotate: 0 }}
              exit="exit"
              transition={still ? { duration: 0 } : { type: "spring", stiffness: 320, damping: 32 }}
              style={{ zIndex: 3 - i }}
              className={`absolute inset-0 ${i ? "pointer-events-none" : "cursor-grab touch-none active:cursor-grabbing"}`}
              drag
              dragListener={i === 0}
              dragSnapToOrigin
              dragElastic={0.9}
              onDrag={(_, info) => setLean(leaning(info, 70))}
              onDragEnd={(_, info) => {
                const a = leaning(info, 90);
                if (a) answer(a);
                else setLean(null);
              }}
            >
              <RetryImg
                src={c.cover}
                alt=""
                loading="eager"
                draggable={false}
                className="h-full w-full select-none rounded-[3px] bg-surface-raised object-cover shadow-[0_18px_44px_rgba(0,0,0,0.5)]"
              />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <div aria-live="polite" className="mt-14 [@media(max-height:700px)]:mt-8 w-full max-w-xs">
        <motion.div
          key={keyOf(top)}
          initial={{ opacity: 0, y: still ? 0 : 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        >
          <p className="truncate text-heading font-medium text-paper">{top.title}</p>
          <p className="truncate text-sub text-content-muted">{top.artist}</p>
        </motion.div>
      </div>

      <div className="mt-6 [@media(max-height:700px)]:mt-3 grid grid-cols-3 gap-3">
        {ANSWERS.map((a) => (
          <button
            key={a.key}
            type="button"
            onClick={() => answer(a.key)}
            className="pressable group flex w-20 flex-col items-center gap-2 [@media(max-height:700px)]:gap-1 text-caption text-content-secondary"
          >
            <span
              className={`flex h-14 w-14 items-center justify-center rounded-full transition-[background-color,color,transform] duration-base ease-out ${
                lean === a.key ? "scale-110 bg-paper text-ink" : "bg-fill text-paper group-hover:bg-fill-strong"
              }`}
            >
              {a.icon ? (
                <svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden>
                  {a.icon}
                </svg>
              ) : (
                <Check size={20} />
              )}
            </span>
            {a.label}
          </button>
        ))}
      </div>
    </>
  );
}
