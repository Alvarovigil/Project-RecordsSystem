"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Avatar from "@/components/ui/Avatar";
import { Disc } from "@/components/record/Disc";
import RetryImg from "@/components/ui/RetryImg";
import { BARE, BLANK, sharp, useReady, type Piece } from "./Stage";

/**
 * Cómo se ve tu perfil al entrar: tú, y tus tres discos.
 *
 * Explica con el dibujo para qué se eligen. Los de ejemplo guardan el sitio,
 * apagados; al elegir uno entra en su hueco y le asoma el vinilo.
 */
export default function ProfilePeek({
  who,
  pieces,
  wait,
}: {
  who: { name: string; handle: string; photo: string | null };
  pieces: Piece[];
  wait: number;
}) {
  return (
    <motion.div
      className="absolute inset-0 flex flex-col items-center justify-center px-[9%]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.6, delay: wait } }}
      exit={{ opacity: 0, transition: { duration: 0.2 } }}
    >
      <Avatar src={who.photo} name={who.name || "Tú"} handle={who.handle} size="xl" />
      <p className="mt-5 max-w-full truncate text-title font-medium text-paper">{who.name || "Tu nombre"}</p>
      {who.handle && <p className="mt-0.5 max-w-full truncate text-sub text-content-muted">@{who.handle}</p>}
      <ul className="mt-12 grid w-full max-w-[44rem] grid-cols-3 gap-[7%]">
        {[0, 1, 2].map((i) => (
          <li key={i} className="min-w-0">
            <span className={`relative block aspect-square ${BLANK}`}>
              <AnimatePresence initial={false}>
                {pieces[i] && <Sleeve key={pieces[i].key} piece={pieces[i]} />}
              </AnimatePresence>
            </span>
            <span
              className={`mt-3 block text-center transition-opacity duration-base ${pieces[i]?.dim ? "opacity-0" : ""}`}
            >
              <span className="block truncate text-sub font-medium text-paper">{pieces[i]?.title}&nbsp;</span>
              <span className="block truncate text-caption text-content-muted">{pieces[i]?.artist}&nbsp;</span>
            </span>
          </li>
        ))}
      </ul>
    </motion.div>
  );
}

function Sleeve({ piece }: { piece: Piece }) {
  const still = useReducedMotion();
  const src = piece.src ? sharp(piece.src) : null;
  const ready = useReady(src);
  const out = { opacity: 0, scale: still ? 1 : 0.92, y: still ? 0 : 10 };
  return (
    <motion.span
      className="absolute inset-0"
      initial={out}
      animate={ready ? { opacity: 1, scale: 1, y: 0 } : out}
      exit={{ opacity: 0, scale: still ? 1 : 0.96, transition: { duration: 0.2 } }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
    >
      {!piece.dim && (
        <motion.span
          className="absolute inset-[3%]"
          initial={{ x: 0 }}
          animate={{ x: ready ? "17%" : 0 }}
          transition={still ? { duration: 0 } : { duration: 0.7, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
        >
          <Disc dress={BARE} />
        </motion.span>
      )}
      <span className="absolute inset-0 overflow-hidden rounded-[3px] bg-surface">
        <RetryImg
          src={src}
          alt=""
          loading="eager"
          decoding="sync"
          draggable={false}
          className={`h-full w-full object-cover ${piece.dim ? "opacity-20" : ""}`}
        />
      </span>
    </motion.span>
  );
}
