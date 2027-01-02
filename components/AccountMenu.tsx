"use client";

import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "@/components/ui/LayerLink";
import { useSession } from "@/hooks/useSession";
import EnterButton from "@/components/app/EnterButton";
import Popover, { MENU_ROW, MenuRule } from "@/components/ui/Popover";
import RetryImg from "@/components/ui/RetryImg";
import SettingsIcon, { type IconName } from "@/components/settings/icons";
import { useInstall } from "@/hooks/useInstall";
import { WISHES_HREF } from "@/lib/shelf-address";
import { opensPanel } from "@/lib/panel-accounts";
import { TOUR_EVENT } from "@/lib/site";

// solo los baja quien los abre
const SettingsDialog = dynamic(() => import("@/components/settings/SettingsDialog"), { ssr: false });
const ContactSheet = dynamic(() => import("@/components/settings/ContactSheet"), { ssr: false });
const LeaveConfirm = dynamic(() => import("@/components/settings/SettingsPanes").then((m) => m.LeaveConfirm), {
  ssr: false,
});

/**
 * Identity in the top bar.
 *
 * Signed out it is a single «Entrar», which opens the entry window over
 * whatever is on screen; looking around never needs an account.
 */
export default function AccountMenu() {
  const { user, profile } = useSession();
  const { ready, standalone } = useInstall();
  const [open, setOpen] = useState(false);
  /** lo que se ha abierto desde el menú; `seen`, para no bajarlo hasta entonces */
  const [layer, setLayer] = useState<"settings" | "contact" | "leave" | null>(null);
  const [seen, setSeen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  // solo sin cuenta (VisitorMark): está desde el HTML, sin esperar a la sesión
  if (!user)
    return (
      <span className="visitor-only">
        <EnterButton />
      </span>
    );

  const initials = (profile?.displayName || "?")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const close = () => setOpen(false);
  const show = (what: "settings" | "contact" | "leave") => {
    close();
    setSeen(true);
    setLayer(what);
  };
  const face = profile?.avatarUrl ? (
    <RetryImg src={profile.avatarUrl} alt="" className="h-full w-full rounded-full object-cover" />
  ) : (
    initials
  );

  return (
    <>
      {/* It is a photograph, so nothing about it says "press me". A ring that
          tightens and a face that lifts is the smallest thing that reads as a
          control without turning the picture into a button. */}
      <button
        ref={button}
        onClick={() => setOpen(!open)}
        aria-label="Tu cuenta"
        aria-expanded={open}
        className={`hit relative flex h-8 w-8 items-center justify-center rounded-full border mono text-[12px] text-paper/80 transition-[border-color,box-shadow,transform] duration-fast hover:scale-105 hover:border-paper ${
          open ? "border-paper shadow-[0_0_0_3px_rgba(245,243,238,0.10)]" : "border-paper/25"
        }`}
      >
        {face}
      </button>

      <Popover
        open={open}
        onClose={close}
        anchor={button}
        label="Tu cuenta"
        place="end"
        className="w-[240px]"
      >
        {/* `data-picker`: con él abierto, escribir no abre el buscador */}
        <div data-picker className="nest-p-1.5">
          {/* Tú arriba, y es la puerta a tu perfil: el nombre y «Mi perfil»
              eran dos filas para lo mismo. */}
          <Link
            href={`/u/${profile?.username ?? ""}`}
            onNavigate={close}
            className="pressable flex items-center gap-3 rounded-in px-2.5 py-2.5 transition-colors hover:bg-fill"
          >
            <span className="mono flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line-strong text-[12px] text-paper/80">
              {face}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sub font-medium text-paper">{profile?.displayName}</span>
              <span className="block truncate text-caption text-content-muted">Ver mi perfil</span>
            </span>
          </Link>
          <MenuRule />
          {/* Only what is not already in the bar two centimetres to the left:
              repeating Actividad or Explorar here made this a second
              navigation that could disagree with the first. */}
          <Item icon="deseos" href={WISHES_HREF} onPress={close}>
            Lista de deseos
          </Item>
          <Item icon="ajustes" onPress={() => show("settings")}>
            Ajustes
          </Item>
          {/* Hiding a control is not security: the door itself is guarded on
              the server. This is only about not showing everybody a door they
              cannot open. */}
          {opensPanel(user.id) && (
            <Item icon="panel" href="/admin" onPress={close}>
              Panel de administración
            </Item>
          )}
          <MenuRule />
          <Item
            icon="ayuda"
            onPress={() => {
              close();
              window.dispatchEvent(new Event(TOUR_EVENT));
            }}
          >
            Cómo funciona
          </Item>
          <Item icon="escribir" onPress={() => show("contact")}>
            Ayuda y contacto
          </Item>
          <Item icon="salir" onPress={() => show("leave")}>
            Cerrar sesión
          </Item>
          {ready && !standalone && (
            <>
              <MenuRule />
              <div className="px-2.5 py-2.5">
                <Link
                  href="/instalar"
                  onNavigate={close}
                  className="pressable flex h-9 items-center justify-center rounded-control bg-paper text-sub font-medium text-ink transition-colors hover:bg-paper/88"
                >
                  Instalar la app
                </Link>
              </div>
            </>
          )}
        </div>
      </Popover>

      {seen && (
        <>
          <SettingsDialog open={layer === "settings"} onClose={() => setLayer(null)} />
          <ContactSheet open={layer === "contact"} onClose={() => setLayer(null)} />
          <LeaveConfirm open={layer === "leave"} onClose={() => setLayer(null)} />
        </>
      )}
    </>
  );
}

/** el nombre a la izquierda y el icono a la derecha: la columna de palabras se lee de un tirón */
function Item({
  icon,
  href,
  onPress,
  children,
}: {
  icon: IconName;
  href?: string;
  onPress: () => void;
  children: React.ReactNode;
}) {
  const cls = `${MENU_ROW} group justify-between text-content hover:bg-fill hover:text-paper focus-visible:bg-fill`;
  const inner = (
    <>
      {children}
      <span className="text-content-muted transition-colors group-hover:text-paper">
        <SettingsIcon name={icon} />
      </span>
    </>
  );
  return href ? (
    <Link href={href} onNavigate={onPress} className={cls}>
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={onPress} className={cls}>
      {inner}
    </button>
  );
}
