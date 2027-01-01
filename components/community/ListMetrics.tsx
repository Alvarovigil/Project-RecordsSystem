"use client";

import { useState } from "react";
import { useLikes, useSaves } from "@/hooks/useListFlags";
import { useRepository } from "@/hooks/useRepository";
import PeopleSheet from "./PeopleSheet";
import { useEntryGate, useIsVisitor } from "@/hooks/useSession";
import { useToast } from "@/components/ui/Toast";
import Tooltip from "@/components/ui/Tooltip";

/**
 * Las dos cifras de una lista: cuánta gente la guarda y cuánta le dio al
 * corazón.
 *
 * Se enseñan siempre juntas porque por separado engañan. Las guardadas son el
 * número serio — alguien le hizo sitio en su estantería y la va a ver cada día
 * — pero son pocas incluso en una lista muy buena, así que solas parecen un
 * fracaso. Los me gusta son baratos y por eso son muchos, y solos convierten
 * cualquier lista con una portada bonita en un éxito. Juntas se leen como lo
 * que son: cuánta gente pasó por delante, y cuánta se quedó.
 *
 * El corazón se pulsa aquí mismo, en la tarjeta, sin abrir la lista. Es la
 * única forma de que el gesto barato sea de verdad barato — si hay que entrar
 * para darlo, deja de medir a quien pasaba por delante.
 */

const fmt = (n: number) =>
  // 1.2k antes que 1247: en una línea de dos cifras juntas, el número exacto
  // no dice nada que el redondeado no diga, y se come el sitio del otro
  n >= 1000 ? `${(n / 1000).toFixed(n < 10000 ? 1 : 0).replace(".", ",").replace(",0", "")}k` : `${n}`;

export function LikeButton({
  listId,
  count,
  size = "sm",
  people = true,
}: {
  listId: string;
  /** lo que dice el backend; el botón le suma tu gesto mientras viaja */
  count: number;
  size?: "sm" | "md";
  /** falso donde el servidor no deja leer quién: el número no se pulsa */
  people?: boolean;
}) {
  const repo = useRepository();
  /** null: nunca se ha abierto, y no hay hoja que montar en cada tarjeta */
  const [who, setWho] = useState<boolean | null>(null);
  const { has, delta, toggle } = useLikes();
  const toast = useToast();
  const gate = useEntryGate();
  // Sin sesión el corazón no es de nadie: no se pinta lleno, ni suma, ni se pulsa.
  const visitor = useIsVisitor();
  const liked = !visitor && has(listId);
  const shown = Math.max(0, count + (visitor ? 0 : delta(listId)));

  const press = async (e: React.MouseEvent) => {
    // vive dentro de un <Link> en la tarjeta: sin esto, dar me gusta te saca
    // de la página que estabas mirando
    e.preventDefault();
    e.stopPropagation();
    if (gate("darle like")) return;
    try {
      await toggle(listId);
    } catch {
      // sin el motivo del servidor: puede ser un bloqueo, y no se cuenta
      toast.show(
        liked
          ? "No se ha podido quitar tu like. Inténtalo otra vez."
          : "No se ha podido guardar tu like. Inténtalo otra vez.",
        { tone: "error" },
      );
    }
  };

  /* los tuyos se cuentan aquí: el que acabas de dar puede ir aún de camino */
  const readLikers = async () => {
    const [all, me] = await Promise.all([
      repo.likersOf(listId),
      visitor ? null : repo.getCurrentProfile().catch(() => null),
    ]);
    if (!me) return all;
    const rest = all.filter((p) => p.id !== me.id);
    return liked ? [me, ...rest] : rest;
  };

  const px = size === "md" ? 16 : 13;
  const text = `tabular-nums ${size === "md" ? "text-sub" : "text-caption"}`;
  const tone = liked ? "text-accent" : "text-content-muted hover:text-paper";
  /* dos zonas que se tocan sin pisarse: el corazón crece hacia la izquierda y
     el número hacia la derecha. Con el dedo, las dos rondan los 40 px */
  const zone =
    "pressable relative py-1 transition-colors after:absolute after:top-1/2 after:h-[max(100%,var(--tap))] after:-translate-y-1/2";

  return (
    <span className="-my-1 flex items-center">
      <button
        onClick={press}
        disabled={visitor}
        aria-pressed={liked}
        aria-label={liked ? "Quitar like" : "Dar like"}
        className={`${zone} ${tone} pr-1.5 disabled:cursor-not-allowed disabled:!text-content-muted after:-left-2 after:right-0 [@media(pointer:coarse)]:after:-left-5`}
      >
        <Heart size={px} filled={liked} />
      </button>
      {shown > 0 && people ? (
        <button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setWho(true);
          }}
          aria-haspopup="dialog"
          aria-label={`${shown} ${shown === 1 ? "like" : "likes"}: ver quién`}
          className={`${zone} ${text} ${tone} underline-offset-4 after:-right-2 after:left-0 hover:underline [@media(pointer:coarse)]:after:-right-8`}
        >
          {fmt(shown)}
        </button>
      ) : (
        <span className={`py-1 ${text} ${liked ? "text-accent" : "text-content-muted"}`}>
          {/* un cero no dice nada; el hueco de ancho cero guarda el alto */}
          {shown > 0 ? fmt(shown) : "\u200b"}
        </span>
      )}
      {who !== null && (
        <PeopleSheet
          open={who}
          onClose={() => setWho(false)}
          title="Likes"
          load={readLikers}
          total={shown}
          empty={shown > 0 ? "No se puede ver quién le ha dado like." : "Todavía nadie le ha dado like."}
        />
      )}
    </span>
  );
}

/** El corazón, y el único sitio del que sale. */
export function Heart({ size = 13, filled = false }: { size?: number; filled?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      aria-hidden
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={filled ? 0 : 1.5}
      // el latido: crece al llenarse y vuelve. Dura poco a propósito — un
      // corazón que rebota medio segundo convierte catorce me gusta seguidos
      // en una pista de baile
      className={`shrink-0 transition-transform duration-200 ${filled ? "scale-110" : "scale-100"}`}
    >
      <path
        d="M8 13.5S1.9 9.9 1.9 5.9A3.3 3.3 0 0 1 8 4.2a3.3 3.3 0 0 1 6.1 1.7c0 4-6.1 7.6-6.1 7.6Z"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Guardadas: el número que no se pulsa, porque guardar se decide dentro — pero
 * que sí se mueve. Si acabas de pulsar "Guardar" en la cabecera, el contador
 * que hay al lado tiene que subir en ese momento; enterarse en la siguiente
 * carga es la clase de detalle que hace dudar de si el botón hizo algo.
 */
export function SaveCount({
  n,
  listId,
  size = "sm",
}: {
  n: number;
  listId: string;
  size?: "sm" | "md";
}) {
  const { delta } = useSaves();
  const visitor = useIsVisitor();
  const shown = Math.max(0, n + (visitor ? 0 : delta(listId)));
  if (shown === 0) return null;
  const said = `${shown} ${shown === 1 ? "persona lo ha guardado" : "personas lo han guardado"}`;
  return (
    <Tooltip label={said}>
      <span
        className={`flex items-center gap-1.5 text-content-muted ${
          size === "md" ? "text-sub" : "text-caption"
        }`}
      >
        <svg
          width={size === "md" ? 15 : 12}
          height={size === "md" ? 15 : 12}
          viewBox="0 0 16 16"
          aria-hidden
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          className="shrink-0"
        >
          {/* un marcador, no una estantería: es la forma que todo el mundo lee
              como "me lo quedo" sin leyenda debajo */}
          <path d="M4 2.6h8v11l-4-2.9-4 2.9v-11Z" strokeLinejoin="round" />
        </svg>
        <span aria-hidden className="tabular-nums">{fmt(shown)}</span>
        <span className="sr-only">{said}</span>
      </span>
    </Tooltip>
  );
}

/** Las dos, en una línea, en el orden en que se leen. */
export default function ListMetrics({
  listId,
  saves,
  likes,
  size = "sm",
  canLike = true,
  people = true,
}: {
  listId: string;
  saves: number;
  likes: number;
  size?: "sm" | "md";
  /** falso si tienes bloqueada a la persona: el servidor no lo aceptaría */
  canLike?: boolean;
  /** si se puede abrir quién le ha dado like */
  people?: boolean;
}) {
  return (
    <span className="flex items-center gap-3">
      {canLike && <LikeButton listId={listId} count={likes} size={size} people={people} />}
      <SaveCount n={saves} listId={listId} size={size} />
    </span>
  );
}
