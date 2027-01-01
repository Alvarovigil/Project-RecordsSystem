"use client";

import { useState } from "react";
import LayerLink from "@/components/ui/LayerLink";
import Avatar from "@/components/ui/Avatar";
import Sheet from "@/components/ui/Sheet";
import type { Notification } from "@/lib/data/types";

/**
 * Las invitaciones, que son preguntas y no noticias.
 *
 * Iban apiladas encima del río, una tarjeta por cada una. Con dos está bien;
 * con quince, la pantalla de Actividad deja de ser Actividad y se convierte en
 * una bandeja de trámites que hay que despachar antes de ver nada — y encima
 * cada tarjeta ocupa cuatro líneas para decir lo que cabe en una.
 *
 * Así que arriba va lo que hace falta saber de un vistazo: **cuántas hay y de
 * quién**, en un renglón con las caras. Dentro se responden todas seguidas, en
 * una hoja alta, que es donde una tarea repetida se hace cómoda. Nada de
 * «aceptar todas»: aceptar es juntar tu colección con la de otra persona, y eso
 * se decide una por una, sabiendo qué se junta y qué no.
 *
 * Las invitaciones a un rack son de antes; las que quedan se contestan igual.
 */
export default function Invites({
  invites,
  onRespond,
}: {
  invites: Notification[];
  onRespond: (id: string, accept: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  if (invites.length === 0) return null;

  const n = invites.length;
  const first = invites[0];
  const both = first.listKind === "collection";

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="pressable mb-8 flex w-full items-center gap-3 rounded-lg bg-fill-subtle px-4 py-3.5 text-left transition-colors hover:bg-fill"
      >
        <span className="flex shrink-0 -space-x-2">
          {invites.slice(0, 3).map((i) => (
            <span key={i.id} className="block rounded-full ring-2 ring-surface">
              <Avatar
                name={i.actor.displayName}
                handle={i.actor.username}
                src={i.actor.avatarUrl}
                size="sm"
              />
            </span>
          ))}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-pretty text-body leading-snug text-paper">
            {n === 1
              ? both
                ? `${first.actor.displayName} quiere compartir su colección contigo`
                : `${first.actor.displayName} te invita a editar un rack`
              : `${n} invitaciones`}
          </span>
          {/* en el teléfono la frase ya ocupa tres líneas, y esto se lee dentro */}
          <span className={`mt-0.5 text-pretty text-caption text-content-muted ${n === 1 && both ? "hidden sm:block" : "block"}`}>
            {n === 1 ? (both ? "Si aceptas, las dos se juntan en una" : (first.listTitle ?? "Un rack privado")) : `${first.actor.displayName} y ${n - 1} más`}
          </span>
        </span>
        <span className="shrink-0 rounded-full bg-paper px-3.5 py-1.5 text-caption font-medium text-ink">
          Responder
        </span>
      </button>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Invitaciones"
        size="tall"
        width={440}
        done
      >
        <ul className="px-3 pb-5 pt-1">
          {invites.map((i) => (
            <li key={i.id} className="border-b border-line last:border-b-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-3 px-2 py-3.5">
                {/* se decide mejor sabiendo quién es y qué rack: los dos se abren */}
                <LayerLink
                  href={`/u/${i.actor.username}`} known={{ profile: i.actor }}
                  onNavigate={() => setOpen(false)}
                  aria-hidden
                  tabIndex={-1}
                  className="pressable shrink-0"
                >
                  <Avatar
                    name={i.actor.displayName}
                    handle={i.actor.username}
                    src={i.actor.avatarUrl}
                    size="md"
                  />
                </LayerLink>
                <span className="min-w-0 flex-1 basis-32">
                  {i.listKind === "collection" ? (
                    <LayerLink
                      href={`/u/${i.actor.username}`} known={{ profile: i.actor }}
                      onNavigate={() => setOpen(false)}
                      className="block truncate text-body text-paper hover:underline"
                    >
                      {i.actor.displayName}
                    </LayerLink>
                  ) : i.listSlug && i.listOwner ? (
                    <LayerLink
                      href={`/u/${i.listOwner}/${i.listSlug}`}
                      onNavigate={() => setOpen(false)}
                      className="block truncate text-body text-paper hover:underline"
                    >
                      {i.listTitle}
                    </LayerLink>
                  ) : (
                    <span className="block truncate text-body text-paper">{i.listTitle ?? "Un rack privado"}</span>
                  )}
                  <span className="block truncate text-caption text-content-muted">
                    {i.listKind === "collection" ? (
                      "Quiere compartir su colección contigo"
                    ) : (
                      <>
                        de{" "}
                        <LayerLink href={`/u/${i.actor.username}`} known={{ profile: i.actor }} onNavigate={() => setOpen(false)} className="hover:text-paper hover:underline">
                          {i.actor.displayName}
                        </LayerLink>
                      </>
                    )}
                  </span>
                </span>
                {/* antes que los botones: es lo que se está aceptando */}
                <p className="w-full text-caption leading-relaxed text-content-muted">
                  {i.listKind === "collection"
                    ? "Si aceptas, vuestras dos colecciones se juntan en una, y cualquiera añade y quita discos. Los repetidos salen una vez. Tus deseos y tus racks siguen siendo solo tuyos. Puedes dejarlo cuando quieras y te quedas con tus discos."
                    : "Si aceptas, el rack sale en tu estantería y puedes añadir discos. Puedes salirte cuando quieras."}
                </p>
                <span className="flex shrink-0 gap-2">
                  <button
                    onClick={() => onRespond(i.id, true)}
                    className="pressable h-9 rounded-full bg-paper px-4 text-caption font-medium text-ink"
                  >
                    Aceptar
                  </button>
                  <button
                    onClick={() => onRespond(i.id, false)}
                    aria-label={`Rechazar la invitación de ${i.actor.displayName}`}
                    className="pressable h-9 rounded-full px-3 text-caption font-medium text-content-muted transition-colors hover:text-paper"
                  >
                    Rechazar
                  </button>
                </span>
              </div>
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}
