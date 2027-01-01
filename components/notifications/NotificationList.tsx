"use client";

import { Fragment, useEffect, useRef } from "react";
import Avatar, { Cover } from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import LayerLink from "@/components/ui/LayerLink";
import Skeleton, { SkeletonText } from "@/components/ui/Skeleton";
import { useNotifications } from "@/hooks/useNotifications";
import { ago } from "@/lib/ago";
import { noticeParts, recordHref } from "@/lib/notice-text";
import { openSearch } from "@/lib/search-door";
import type { Notification } from "@/lib/data/types";
import { briefRecord } from "@/lib/public-record";

/** a partir de aquí, la lista se parte por fechas; con menos, el título sobra */
const GROUP_FROM = 7;

/**
 * Las notificaciones: quién y qué, en claro; lo que ha pasado, en gris.
 *
 * La fila no se toca: se toca lo que nombra, y cada cosa lleva a sí misma.
 *
 * Abrir el panel no las da por leídas: con el filtro «Sin leer» al lado, se
 * vaciaría solo. Se lee la que se sigue por cualquiera de sus enlaces o se
 * contesta, o todas de una vez. El filtro lo lleva
 * la cabecera (NotificationBell), en la misma línea que el título.
 */
export default function NotificationList({
  onlyUnread,
  onNavigate,
}: {
  onlyUnread: boolean;
  onNavigate: () => void;
}) {
  // donde se queda el teclado si la fila que se contesta desaparece
  const box = useRef<HTMLDivElement>(null);
  return (
    <div ref={box} tabIndex={-1} className="outline-none">
      <Notices onlyUnread={onlyUnread} onNavigate={onNavigate} onGone={() => box.current?.focus({ preventScroll: true })} />
    </div>
  );
}

function Notices({
  onlyUnread,
  onNavigate,
  onGone,
}: {
  onlyUnread: boolean;
  onNavigate: () => void;
  onGone: () => void;
}) {
  const { items, failed, markRead, respond, reload } = useNotifications();

  if (failed)
    return (
      <Quiet
        title="No hemos podido cargar tus notificaciones"
        body="Comprueba la conexión e inténtalo otra vez."
        action={{ label: "Reintentar", onClick: reload }}
      />
    );
  if (items === null) return <Loading />;
  if (items.length === 0)
    return (
      <Quiet
        title="No tienes notificaciones"
        body="Te avisaremos cuando alguien te siga, guarde un rack tuyo o quiera compartir su colección contigo."
        action={{
          label: "Buscar gente",
          onClick: () => {
            onNavigate();
            openSearch({ mode: "people" });
          },
        }}
      />
    );

  const shown = onlyUnread ? items.filter((n) => !n.read) : items;
  if (shown.length === 0) return <Quiet title="Estás al día" body="No te queda ninguna sin leer." />;

  const grouped = shown.length >= GROUP_FROM;
  return (
    <ul className="nest-p-1.5 pt-0 max-md:p-2">
      {shown.map((n, i) => {
        const when = period(n.at);
        return (
          <Fragment key={n.id}>
            {grouped && (i === 0 || period(shown[i - 1].at) !== when) && (
              <li className={`px-3 pb-1 text-caption text-content-faint ${i === 0 ? "pt-1" : "pt-4"}`}>
                <h3>{when}</h3>
              </li>
            )}
            <Item
              n={n}
              // la que espera respuesta sigue pendiente aunque se mire quién es
              onRead={() => {
                if (!n.read && !n.actionable) void markRead([n.id]);
              }}
              onNavigate={onNavigate}
              onRespond={(ok) => void respond(n.id, ok)}
              onGone={onGone}
            />
          </Fragment>
        );
      })}
    </ul>
  );
}

function period(iso: string) {
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  const at = new Date(iso);
  if (at >= day) return "Hoy";
  day.setDate(day.getDate() - 6);
  return at >= day ? "Esta semana" : "Antes";
}

function Item({
  n,
  onRead,
  onNavigate,
  onRespond,
  onGone,
}: {
  n: Notification;
  onRead: () => void;
  onNavigate: () => void;
  onRespond: (ok: boolean) => void;
  onGone: () => void;
}) {
  const row = useRef<HTMLLIElement>(null);
  const asking = n.kind === "invite" && n.actionable;
  const answered = useRef<boolean | null>(null);
  const answer = (ok: boolean) => {
    answered.current = ok;
    onRespond(ok);
    // los botones se van: el teclado se queda en la fila, en su primer enlace;
    // con «Sin leer» puesto se va la fila entera
    requestAnimationFrame(() => {
      const link = row.current?.querySelector("a");
      if (link) link.focus({ preventScroll: true });
      else if (!row.current) onGone();
    });
  };
  // si no se ha podido enviar, vuelven los botones, y el teclado al que se pulsó
  useEffect(() => {
    if (!asking || answered.current === null) return;
    if (document.activeElement === document.body || row.current?.contains(document.activeElement))
      row.current?.querySelectorAll("button")[answered.current ? 0 : 1]?.focus({ preventScroll: true });
    answered.current = null;
  }, [asking]);
  const strong = n.read ? "text-paper/80" : "font-medium text-paper";
  // también al abrirlo en otra pestaña: `onNavigate` solo cierra el panel
  const link = { onClick: onRead, onNavigate };
  return (
    // a la misma altura, la fecha y la primera línea; la cara y la portada, arriba
    <li ref={row} className="relative flex items-baseline gap-2.5 px-3 py-2 max-md:py-2.5">
      {!n.read && (
        <span
          role="img"
          aria-label="Sin leer"
          className="absolute left-0.5 top-[1.3125rem] h-[5px] w-[5px] rounded-full bg-accent"
        />
      )}
      {/* tan alto como la cara: una sola línea queda centrada con ella */}
      <div className="flex min-h-[30px] min-w-0 flex-1 flex-col justify-center pl-10">
        <p className="text-caption text-content-muted [overflow-wrap:anywhere] [text-wrap:pretty] max-md:!leading-6">
          {/* la cara va dentro del nombre: son un solo enlace, aunque se vea a su lado */}
          <LayerLink {...link} href={`/u/${n.actor.username}`} known={{ profile: n.actor }} className={`${LINK} ${strong}`}>
            <span className="absolute left-3 top-2 leading-[0] max-md:top-2.5 max-md:-m-2 max-md:p-2">
              <Avatar name={n.actor.displayName} handle={n.actor.username} src={n.actor.avatarUrl} size="sm" />
            </span>
            {n.actor.displayName}
          </LayerLink>{" "}
          {noticeParts(n).map((p, i) => {
            if (typeof p === "string") return p;
            // el artista acompaña al disco: se puede tocar, pero no compite con él
            const tone = p.what === "artist" ? "hover:text-paper" : strong;
            return p.href ? (
              <LayerLink key={i} {...link} href={p.href} className={`${LINK} ${tone}`}>
                {p.name}
              </LayerLink>
            ) : (
              <span key={i} className={p.what === "artist" ? undefined : strong}>
                {p.name}
              </span>
            );
          })}
        </p>
        {n.note && <span className="mt-0.5 line-clamp-2 text-caption text-content-faint">«{n.note}»</span>}
        {asking && n.listKind === "collection" && (
          <span className="mt-0.5 text-caption text-content-faint [text-wrap:pretty]">
            Si aceptas, las dos se juntan en una. Los deseos y los racks, no.
          </span>
        )}
        {asking && (
          <span className="mt-2 flex gap-1.5 max-md:mt-3 max-md:gap-2">
            <Button size="sm" variant="primary" className={SMALL} onClick={() => answer(true)}>
              Aceptar
            </Button>
            <Button size="sm" variant="ghost" className={SMALL} onClick={() => answer(false)}>
              Rechazar
            </Button>
          </span>
        )}
      </div>
      {n.release?.cover && (
        // el mismo sitio que el título, que es el que se lee y se tabula
        <LayerLink
          {...link}
          href={recordHref(n.release.slug)}
          known={{ record: briefRecord(n.release) }}
          aria-hidden
          tabIndex={-1}
          className="pressable w-[30px] shrink-0 self-start transition-opacity hover:opacity-80 max-md:-m-2 max-md:box-content max-md:p-2"
        >
          <Cover src={n.release.cover} alt="" className="rounded-[2px]" />
        </LayerLink>
      )}
      <time
        dateTime={n.at}
        aria-label={ago(n.at)}
        className="min-w-9 shrink-0 whitespace-nowrap text-right text-caption tabular-nums text-content-faint"
      >
        {ago(n.at).replace("hace ", "")}
      </time>
    </li>
  );
}

/** cada línea mide 24 px con el dedo, y el enlace la ocupa entera sin pisar la otra */
const LINK =
  "rounded-[3px] underline-offset-[3px] transition-colors hover:underline hover:decoration-paper/40 max-md:py-[3px]";

/** más pequeños que `sm`: contestan a una línea de texto, no a una pantalla */
const SMALL = "!h-7 !px-3 !text-caption max-md:!h-8";

function Quiet({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="flex flex-col items-center px-8 pb-10 pt-8 text-center">
      <p className="text-sub font-medium text-paper">{title}</p>
      <p className="mt-1 max-w-[34ch] text-caption text-content-muted [text-wrap:balance]">{body}</p>
      {action && (
        <Button size="sm" variant="secondary" className={`mt-4 ${SMALL}`} onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
}

/** las filas que vienen, con sus mismas medidas */
function Loading() {
  return (
    <div role="status" aria-label="Cargando notificaciones" className="nest-p-1.5 pt-0 max-md:p-2">
      {["72%", "54%", "80%", "62%"].map((w) => (
        <div key={w} className="flex items-center gap-2.5 px-3 py-2 text-caption max-md:py-2.5">
          <Skeleton className="h-[30px] w-[30px] shrink-0" radius={999} />
          <span className="flex-1">
            <SkeletonText w={w} />
          </span>
          <SkeletonText w="1.5rem" />
        </div>
      ))}
    </div>
  );
}
