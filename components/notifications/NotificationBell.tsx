"use client";

import { useRef, useState } from "react";
import Popover from "@/components/ui/Popover";
import Sheet from "@/components/ui/Sheet";
import Tooltip from "@/components/ui/Tooltip";
import { useDevice } from "@/hooks/useDevice";
import { useHydrated } from "@/hooks/useHydrated";
import { useNotifications } from "@/hooks/useNotifications";
import { useSession } from "@/hooks/useSession";
import NotificationList from "./NotificationList";
import NotificationSettings from "./NotificationSettings";

/**
 * La campana, y lo que despliega: un panel colgado de ella con ratón, una hoja
 * en el teléfono. Los ajustes se abren dentro del mismo sitio, y se vuelve.
 */
export default function NotificationBell({ className = "" }: { className?: string }) {
  const { user } = useSession();
  const { isPhone } = useDevice();
  const hydrated = useHydrated();
  const { unread, markRead } = useNotifications();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const gear = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const [settings, setSettings] = useState(false);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [at, setAt] = useState({ top: 0, right: 0 });

  if (!hydrated || !user) return null;

  const close = () => setOpen(false);
  const toggle = () => {
    const box = button.current!.getBoundingClientRect();
    setAt({ top: box.bottom + 12, right: Math.max(16, window.innerWidth - box.right - 52) });
    setSettings(false);
    setOnlyUnread(false);
    setOpen(!open);
  };
  // cada uno se va al pulsarlo: el teclado pasa al que ocupa su sitio
  const showSettings = (on: boolean) => {
    setSettings(on);
    requestAnimationFrame(() => (on ? back : gear).current?.focus({ preventScroll: true }));
  };
  const title = settings ? "Ajustes de notificaciones" : "Notificaciones";
  const tools = settings ? (
    <button
      ref={back}
      onClick={() => showSettings(false)}
      aria-label="Volver a las notificaciones"
      className={`${TOOL} px-2`}
    >
      Volver
    </button>
  ) : (
    <div className="flex items-center">
      {/* sin nada pendiente no hay qué filtrar; puesto, se queda para quitarlo */}
      {(unread > 0 || onlyUnread) && (
        <button
          onClick={() => {
            setOnlyUnread(!onlyUnread);
            if (unread === 0) gear.current?.focus({ preventScroll: true });
          }}
          aria-pressed={onlyUnread}
          className={`${TOOL} gap-1 px-2 max-md:px-1.5 md:mr-1 ${onlyUnread ? "bg-fill-strong !text-paper" : ""}`}
        >
          {/* en em: también se va cuando lo estrecho es la letra, que ha crecido */}
          Sin leer
          {unread > 0 && <span className="tabular-nums [@media(max-width:22.4em)]:hidden">{unread > 99 ? "99+" : unread}</span>}
        </button>
      )}
      {unread > 0 && (
        <Tooltip label="Marcar todas como leídas">
          <button
            onClick={() => {
              void markRead();
              // el botón se va con lo que marca: el teclado pasa al de al lado
              gear.current?.focus({ preventScroll: true });
            }}
            aria-label="Marcar todas como leídas"
            className={`${TOOL} ${ICON}`}
          >
            <Checks />
          </button>
        </Tooltip>
      )}
      <Tooltip label="Ajustes">
        <button
          ref={gear}
          onClick={() => showSettings(true)}
          aria-label="Ajustes de notificaciones"
          className={`${TOOL} ${ICON} -mr-1.5 max-md:-mr-3`}
        >
          <Gear />
        </button>
      </Tooltip>
    </div>
  );
  const content = settings ? (
    <NotificationSettings onNavigate={close} />
  ) : (
    <NotificationList onlyUnread={onlyUnread} onNavigate={close} />
  );

  return (
    <>
      <button
        ref={button}
        onClick={toggle}
        aria-expanded={open}
        aria-label={
          unread === 0 ? "Notificaciones" : `Notificaciones, ${unread} sin leer`
        }
        title="Notificaciones"
        className={`pressable hit relative flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-150 ${
          open ? "bg-fill text-paper" : "text-paper/60 hover:text-paper"
        } ${className}`}
      >
        <Bell />
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold leading-none tabular-nums text-white ring-2 ring-ink"
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {isPhone ? (
        <Sheet open={open} onClose={close} title={title} action={tools} size="tall">
          {content}
        </Sheet>
      ) : (
        <Popover
          open={open}
          onClose={close}
          anchor={button}
          label={title}
          style={{ ...at, transformOrigin: "top right" }}
          className="w-[368px] max-w-[calc(100vw-2rem)]"
        >
          {/* `data-picker`: con él abierto, escribir no abre el buscador */}
          <div data-picker className="flex max-h-[min(640px,calc(100dvh-6rem))] flex-col">
            <div className="flex shrink-0 items-center justify-between px-4 pb-1.5 pt-2.5">
              <h2 className="text-sub font-medium text-paper">{title}</h2>
              {tools}
            </div>
            <div className="scroll-y min-h-0 overflow-y-auto">{content}</div>
          </div>
        </Popover>
      )}
    </>
  );
}

/** los mandos de la cabecera: se ven pequeños y se tocan con 44 px de alto */
const TOOL =
  "pressable hit-y flex h-7 shrink-0 items-center justify-center rounded-full text-caption text-content-muted transition-colors hover:bg-fill hover:text-paper";
/** con el dedo, 44 px también de ancho: van pegados y uno no se deshace */
const ICON = "w-7 [@media(pointer:coarse)]:w-tap";

function Bell() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
      <path
        d="M10 2.8a4.9 4.9 0 0 0-4.9 4.9c0 4-1.6 5.5-1.6 5.5h13s-1.6-1.5-1.6-5.5A4.9 4.9 0 0 0 10 2.8ZM8.3 16a1.9 1.9 0 0 0 3.4 0"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Checks() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="m1.8 8.6 2.8 2.8 6-6.4M7.6 11l.4.4 6-6.4"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** mandos y no un engranaje: a este tamaño el engranaje parece un sol */
function Gear() {
  return (
    <svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden>
      <path
        d="M2.5 5.5h6M12.5 5.5h3M2.5 12.5h3M9.5 12.5h6"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="10.5" cy="5.5" r="2" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="7.5" cy="12.5" r="2" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}
