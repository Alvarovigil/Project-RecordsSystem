"use client";

import { useState } from "react";
import Avatar, { Cover } from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import LayerLink from "@/components/ui/LayerLink";
import Segmented from "@/components/ui/Segmented";
import { SkeletonActivity } from "@/components/ui/Skeleton";
import { useNotifications } from "@/hooks/useNotifications";
import { ago } from "@/lib/ago";
import { noticeHref, noticeText } from "@/lib/notice-text";
import { openSearch } from "@/lib/search-door";
import type { Notification } from "@/lib/data/types";

/**
 * Las notificaciones: sin leer con su punto, leídas más apagadas.
 *
 * Abrir el panel no las da por leídas: con el filtro «Sin leer» al lado, se
 * vaciaría solo. Se lee la que se toca, o todas de una vez.
 */
export default function NotificationList({ onNavigate }: { onNavigate: () => void }) {
  const { items, failed, unread, markRead, respond, reload } = useNotifications();
  const [only, setOnly] = useState<"all" | "unread">("all");

  if (failed)
    return (
      <EmptyState
        title="No hemos podido cargar tus notificaciones"
        body="Puede ser la conexión."
        action={{ label: "Reintentar", onClick: reload }}
      />
    );
  if (items === null)
    return (
      <div className="px-4 pb-4">
        <SkeletonActivity n={4} />
      </div>
    );
  if (items.length === 0)
    return (
      <EmptyState
        title="Nada por aquí todavía"
        body="Cuando alguien te siga, te invite a un rack o se guarde uno tuyo, lo verás aquí."
        action={{
          label: "Buscar gente",
          onClick: () => {
            onNavigate();
            openSearch({ mode: "people" });
          },
        }}
      />
    );

  const shown = only === "all" ? items : items.filter((n) => !n.read);
  return (
    <>
      <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-4 md:pt-1">
        <Segmented
          size="sm"
          value={only}
          onChange={setOnly}
          segments={[
            { value: "all", label: "Todas" },
            { value: "unread", label: "Sin leer", count: unread || undefined },
          ]}
        />
        {unread > 0 && (
          <button
            onClick={() => void markRead()}
            className="pressable hit shrink-0 text-caption font-medium text-content-secondary transition-colors hover:text-paper"
          >
            Marcar como leídas
          </button>
        )}
      </div>
      {shown.length === 0 ? (
        <p className="px-4 pb-14 pt-12 text-center text-sub text-content-muted">Estás al día</p>
      ) : (
        <ul className="px-2 pb-3">
          {shown.map((n) => (
            <Item
              key={n.id}
              n={n}
              onOpen={() => {
                if (!n.read) void markRead([n.id]);
                onNavigate();
              }}
              onRespond={(ok) => void respond(n.id, ok)}
            />
          ))}
        </ul>
      )}
    </>
  );
}

function Item({ n, onOpen, onRespond }: { n: Notification; onOpen: () => void; onRespond: (ok: boolean) => void }) {
  const asking = n.kind === "invite" && n.actionable;
  const body = (
    <>
      <Avatar name={n.actor.displayName} handle={n.actor.username} src={n.actor.avatarUrl} size="md" />
      <span className="min-w-0 flex-1">
        <span
          className={`block text-sub leading-snug [text-wrap:pretty] ${n.read ? "text-content-muted" : "text-content-secondary"}`}
        >
          <span className={`font-medium ${n.read ? "text-content-secondary" : "text-paper"}`}>{n.actor.displayName}</span>{" "}
          {noticeText(n)}
        </span>
        {n.note && <span className="mt-0.5 line-clamp-2 block text-caption text-content-muted">«{n.note}»</span>}
        <time dateTime={n.at} className="mt-0.5 block text-caption tabular-nums text-content-faint">
          {ago(n.at)}
        </time>
        {asking && (
          <span className="mt-2.5 flex gap-2">
            <Button size="sm" variant="primary" onClick={() => onRespond(true)}>
              Aceptar
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onRespond(false)}>
              Rechazar
            </Button>
          </span>
        )}
      </span>
      {n.release?.cover && (
        <span className="w-10 shrink-0">
          <Cover src={n.release.cover} alt="" className="rounded-[3px]" />
        </span>
      )}
      <span
        role={n.read ? undefined : "img"}
        aria-label={n.read ? undefined : "Sin leer"}
        className={`mt-1.5 h-2 w-2 shrink-0 self-start rounded-full ${n.read ? "" : "bg-accent"}`}
      />
    </>
  );
  const cls = "flex w-full items-start gap-3 rounded-md px-2 py-3 text-left";
  return (
    <li className="border-b border-line last:border-b-0">
      {/* la que espera respuesta se contesta aquí mismo: no lleva a otro sitio */}
      {asking ? (
        <div className={cls}>{body}</div>
      ) : (
        <LayerLink href={noticeHref(n)} onNavigate={onOpen} className={`pressable transition-colors hover:bg-fill ${cls}`}>
          {body}
        </LayerLink>
      )}
    </li>
  );
}
