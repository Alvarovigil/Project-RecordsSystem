"use client";

import { Fragment, useEffect, useRef } from "react";
import Avatar, { Cover } from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import LayerLink from "@/components/ui/LayerLink";
import Skeleton, { SkeletonText } from "@/components/ui/Skeleton";
import { useNotifications } from "@/hooks/useNotifications";
import { ago } from "@/lib/ago";
import { noticeHref, noticeText } from "@/lib/notice-text";
import { openSearch } from "@/lib/search-door";
import type { Notification } from "@/lib/data/types";

/** a partir de aquí, la lista se parte por fechas; con menos, el título sobra */
const GROUP_FROM = 7;

/**
 * Las notificaciones: quién y qué, en claro; lo que ha pasado, en gris.
 *
 * Abrir el panel no las da por leídas: con el filtro «Sin leer» al lado, se
 * vaciaría solo. Se lee la que se toca, o todas de una vez. El filtro lo lleva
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
        body="Te avisaremos cuando alguien te siga, te invite a un rack o guarde uno tuyo."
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
    <ul className="px-1 pb-2 max-md:px-2 max-md:pt-2">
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
              onOpen={() => {
                if (!n.read) void markRead([n.id]);
                onNavigate();
              }}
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
  onOpen,
  onRespond,
  onGone,
}: {
  n: Notification;
  onOpen: () => void;
  onRespond: (ok: boolean) => void;
  onGone: () => void;
}) {
  const row = useRef<HTMLLIElement>(null);
  const asking = n.kind === "invite" && n.actionable;
  const answered = useRef<boolean | null>(null);
  const answer = (ok: boolean) => {
    answered.current = ok;
    onRespond(ok);
    // los botones se van: el teclado se queda en la fila, que pasa a ser un
    // enlace; con «Sin leer» puesto se va la fila entera
    requestAnimationFrame(() => {
      const link = row.current?.querySelector("a");
      if (link) link.focus({ preventScroll: true });
      else if (!row.current) onGone();
    });
  };
  // si no se ha podido enviar, vuelven los botones, y el teclado al que se pulsó
  useEffect(() => {
    if (!asking || answered.current === null) return;
    if (document.activeElement === document.body)
      row.current?.querySelectorAll("button")[answered.current ? 0 : 1]?.focus({ preventScroll: true });
    answered.current = null;
  }, [asking]);
  const strong = n.read ? "text-paper/80" : "font-medium text-paper";
  const body = (
    <>
      {!n.read && (
        <span
          role="img"
          aria-label="Sin leer"
          className="absolute left-0.5 top-[1.3125rem] h-[5px] w-[5px] rounded-full bg-accent"
        />
      )}
      <span className="shrink-0 self-start leading-[0]">
        <Avatar name={n.actor.displayName} handle={n.actor.username} src={n.actor.avatarUrl} size="sm" />
      </span>
      {/* tan alto como la cara: una sola línea queda centrada con ella */}
      <span className="flex min-h-[30px] min-w-0 flex-1 flex-col justify-center">
        <span className="line-clamp-4 text-caption text-content-muted [overflow-wrap:anywhere] [text-wrap:pretty]">
          <span className={strong}>{n.actor.displayName}</span> <What n={n} className={strong} />
        </span>
        {n.note && <span className="mt-0.5 line-clamp-2 text-caption text-content-faint">«{n.note}»</span>}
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
      </span>
      {n.release?.cover && (
        <span className="w-[30px] shrink-0 self-start">
          <Cover src={n.release.cover} alt="" className="rounded-[2px]" />
        </span>
      )}
      <time
        dateTime={n.at}
        aria-label={ago(n.at)}
        className="min-w-9 shrink-0 whitespace-nowrap text-right text-caption tabular-nums text-content-faint"
      >
        {ago(n.at).replace("hace ", "")}
      </time>
    </>
  );
  // a la misma altura, la fecha y la primera línea; la cara y la portada, arriba
  const cls = "relative flex w-full items-baseline gap-2.5 rounded-md px-3 py-2 text-left max-md:py-2.5";
  return (
    <li ref={row}>
      {/* la que espera respuesta se contesta aquí mismo: no lleva a otro sitio */}
      {asking ? (
        <div className={cls}>{body}</div>
      ) : (
        <LayerLink href={noticeHref(n)} onNavigate={onOpen} className={`pressable transition-colors hover:bg-fill focus-visible:!outline-offset-[-2px] ${cls}`}>
          {body}
        </LayerLink>
      )}
    </li>
  );
}

/** más pequeños que `sm`: contestan a una línea de texto, no a una pantalla */
const SMALL = "!h-7 !px-3 !text-caption max-md:!h-8";

/**
 * La frase de siempre, con el disco y el rack en claro. Sin sus comillas: ya
 * los separa el tono.
 */
function What({ n, className }: { n: Notification; className: string }) {
  const text = noticeText(n);
  const { release, listTitle } = n;
  // el disco se busca con su artista, y el rack desde el final: un título corto
  // («Te») también está dentro del verbo
  const found = [
    release && { name: release.title, i: text.indexOf(`${release.title}, de ${release.artist}`), long: release.title.length },
    listTitle && { name: listTitle, i: text.lastIndexOf(`«${listTitle}»`), long: listTitle.length + 2 },
  ];
  const parts: React.ReactNode[] = [];
  let at = 0;
  for (const f of found) {
    if (!f || f.i < at) continue;
    parts.push(
      text.slice(at, f.i),
      <span key={f.i} className={className}>
        {f.name}
      </span>,
    );
    at = f.i + f.long;
  }
  return (
    <>
      {parts}
      {text.slice(at)}
    </>
  );
}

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
    <div role="status" aria-label="Cargando notificaciones" className="px-1 pb-2 max-md:px-2 max-md:pt-2">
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
