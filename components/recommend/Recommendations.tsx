"use client";

import { useState } from "react";
import Link from "next/link";
import Avatar from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import Crate from "@/components/ui/Crate";
import RetryImg from "@/components/ui/RetryImg";
import { cleanArtist } from "@/lib/artist";
import type { Recommendation } from "@/lib/data/types";

/** cuántas se ven de entrada: debajo está Actividad, y tiene que asomar */
const FEW = 2;

/**
 * Lo que te han recomendado, arriba de Actividad.
 *
 * No va en el río: va dirigido a ti y pide algo, como una invitación. Pero no
 * es un trámite, es un disco que alguien ha elegido para ti, así que se enseña
 * entero (la portada, la nota, quién) y no como una fila más.
 *
 * Contestar es siempre opcional y nunca se le cuenta a quien lo envió.
 */
export default function Recommendations({
  items,
  coversOf,
  owns,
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
  /** la que se está guardando */
  busy: string | null;
  onSave: (r: Recommendation) => void;
  onOwned: (r: Recommendation) => void;
  onDismiss: (r: Recommendation) => void;
  /** los tres puntos: denunciar, bloquear */
  menu?: (r: Recommendation) => React.ReactNode;
}) {
  const [all, setAll] = useState(false);
  if (items.length === 0) return null;
  const shown = all ? items : items.slice(0, FEW);
  return (
    <section aria-label="Recomendaciones" className="mb-8">
      <h2 className="label text-content-faint">Para ti</h2>
      <ul className="mt-3 space-y-2.5">
        {shown.map((r) => (
          <li key={r.id} className="rounded-lg bg-fill-subtle p-4">
            <div className="flex items-center gap-2.5">
              <Link
                href={`/u/${r.from.username}`}
                className="pressable hit flex min-w-0 flex-1 items-center gap-2.5"
              >
                <Avatar name={r.from.displayName} handle={r.from.username} src={r.from.avatarUrl} size="sm" />
                <span className="line-clamp-3 text-sub text-content-secondary">
                  <span className="font-medium text-paper">{r.from.displayName}</span> te recomienda{" "}
                  {r.release ? "un disco" : "un rack"}
                </span>
              </Link>
              {menu?.(r)}
            </div>

            <Subject r={r} covers={r.list ? coversOf(r.list.id) : []} />

            {r.release && owns(r.release.slug) && (
              <p className="mt-3 text-sub text-content-muted">Ya está en tu colección.</p>
            )}

            {r.note && (
              <p className="mt-3 whitespace-pre-line break-words text-body text-content-secondary sm:hidden">«{r.note}»</p>
            )}

            <div className="mt-4 flex flex-wrap gap-x-2 gap-y-1 [&>button]:px-3.5 [&>button]:text-sub">
              {(!r.release && !r.list) || (r.release && owns(r.release.slug)) ? (
                <Button onClick={() => onDismiss(r)}>Quitar</Button>
              ) : r.release ? (
                <>
                  <Button variant="primary" loading={busy === r.id} onClick={() => onSave(r)}>
                    Lo quiero
                  </Button>
                  <Button disabled={busy === r.id} onClick={() => onOwned(r)}>
                    Ya lo tengo
                  </Button>
                  <Button variant="ghost" disabled={busy === r.id} onClick={() => onDismiss(r)}>
                    Descartar
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="primary" loading={busy === r.id} onClick={() => onSave(r)}>
                    Guardar rack
                  </Button>
                  <Button variant="ghost" disabled={busy === r.id} onClick={() => onDismiss(r)}>
                    Descartar
                  </Button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
      {items.length > shown.length && (
        <Button variant="ghost" block className="mt-2" onClick={() => setAll(true)}>
          Ver las {items.length} recomendaciones
        </Button>
      )}
    </section>
  );
}

function Subject({ r, covers }: { r: Recommendation; covers: string[] }) {
  if (!r.release && !r.list) {
    return (
      <p className="mt-3 rounded-md bg-fill-subtle px-3.5 py-3 text-sub text-content-muted">
        {/* sin causa: borrado, privado o un bloqueo por medio se dicen igual */}
        Este rack no está disponible.
      </p>
    );
  }
  const href = r.release ? `/disco/${r.release.slug}` : r.list ? `/u/${r.list.ownerHandle}/${r.list.slug}` : null;
  if (!href) return null;
  const title = r.release?.title ?? r.list!.title;
  const under = r.release
    ? cleanArtist(r.release.artist)
    : `de @${r.list!.ownerHandle}`;
  return (
    <Link href={href} className="pressable mt-3.5 flex items-center gap-4">
      {r.release ? (
        <RetryImg
          src={r.release.cover}
          alt=""
          className="h-24 w-24 shrink-0 rounded-[3px] object-cover sm:h-28 sm:w-28"
        />
      ) : (
        <span className="block w-24 shrink-0 sm:w-28">
          <Crate covers={covers.slice(0, 3)} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="line-clamp-3 text-heading text-paper">{title}</span>
        <span className="mt-1 block truncate text-sub text-content-muted">{under}</span>
        {/* con sitio, la nota va al lado de la portada; en el teléfono, debajo y a lo ancho */}
        {r.note && (
          <span className="mt-2.5 hidden whitespace-pre-line break-words text-body text-content-secondary sm:block">
            «{r.note}»
          </span>
        )}
      </span>
    </Link>
  );
}
