"use client";

import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSession } from "@/hooks/useSession";
import Popover from "@/components/ui/Popover";
import RetryImg from "@/components/ui/RetryImg";
import SettingsIcon, { type IconName } from "@/components/settings/icons";
import { useInstall } from "@/hooks/useInstall";
import { TOUR_EVENT } from "@/lib/site";

// solo los baja quien los abre
const SettingsDialog = dynamic(() => import("@/components/settings/SettingsDialog"), { ssr: false });
const LeaveConfirm = dynamic(() => import("@/components/settings/SettingsPanes").then((m) => m.LeaveConfirm), {
  ssr: false,
});

/**
 * Identity in the top bar.
 *
 * Signed out it is a single "Entrar" button; the app already works without an
 * account, so this never blocks anything — it only offers to keep your
 * collection and let other people see it.
 */
export default function AccountMenu() {
  const { available, loading, user, profile, signInWithGoogle } = useSession();
  const { ready, standalone } = useInstall();
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState({ top: 0, right: 0 });
  /** lo que se ha abierto desde el menú; `seen`, para no bajarlo hasta entonces */
  const [layer, setLayer] = useState<"settings" | "leave" | null>(null);
  const [seen, setSeen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  if (!available || loading) return null;

  if (!user) {
    return (
      <button
        onClick={signInWithGoogle}
        className="hit flex h-8 items-center gap-2 border border-paper/25 px-3 text-[12px] uppercase tracking-[0.18em] text-paper/70 transition hover:border-paper/60 hover:text-paper"
      >
        <GoogleMark />
        Entrar
      </button>
    );
  }

  const initials = (profile?.displayName || "?")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const close = () => setOpen(false);
  const toggle = () => {
    const box = button.current!.getBoundingClientRect();
    setAt({ top: box.bottom + 12, right: Math.max(16, window.innerWidth - box.right) });
    setOpen(!open);
  };
  const show = (what: "settings" | "leave") => {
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
        onClick={toggle}
        aria-label="Tu cuenta"
        aria-expanded={open}
        title={profile ? `${profile.displayName} · tu cuenta` : "Tu cuenta"}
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
        style={{ ...at, transformOrigin: "top right" }}
        className="w-[260px]"
      >
        {/* `data-picker`: con él abierto, escribir no abre el buscador */}
        <div data-picker className="p-1.5">
          {/* Tú arriba, y es la puerta a tu perfil: el nombre y «Mi perfil»
              eran dos filas para lo mismo. */}
          <Link
            href={`/u/${profile?.username ?? ""}`}
            onClick={close}
            className="pressable flex items-center gap-3 rounded-control px-2.5 py-2.5 transition-colors hover:bg-fill"
          >
            <span className="mono flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line-strong text-[12px] text-paper/80">
              {face}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sub font-medium text-paper">{profile?.displayName}</span>
              <span className="block truncate text-caption text-content-muted">Ver mi perfil</span>
            </span>
          </Link>
          <Rule />
          {/* Only what is not already in the bar two centimetres to the left:
              repeating Actividad or Explorar here made this a second
              navigation that could disagree with the first. */}
          <Item icon="deseos" href="/coleccion?lista=deseos" onPress={close}>
            Lista de deseos
          </Item>
          <Item icon="ajustes" onPress={() => show("settings")}>
            Ajustes
          </Item>
          {/* Hiding a control is not security: the door itself is guarded on
              the server. This is only about not showing everybody a door they
              cannot open. */}
          {profile?.username?.toLowerCase() === "rackrclub" && (
            <Item icon="panel" href="/admin" onPress={close}>
              Panel de administración
            </Item>
          )}
          <Rule />
          <Item
            icon="ayuda"
            onPress={() => {
              close();
              window.dispatchEvent(new Event(TOUR_EVENT));
            }}
          >
            Cómo funciona
          </Item>
          <Item icon="escribir" href="mailto:rackr.club@gmail.com" onPress={close}>
            Escríbenos
          </Item>
          <Item icon="salir" onPress={() => show("leave")}>
            Cerrar sesión
          </Item>
          {ready && !standalone && (
            <Link
              href="/instalar"
              onClick={close}
              className="pressable m-1 mt-2 flex h-10 items-center justify-center rounded-full bg-paper text-sub font-medium text-ink transition-colors hover:bg-paper/88"
            >
              Instalar la app
            </Link>
          )}
        </div>
      </Popover>

      {seen && (
        <>
          <SettingsDialog open={layer === "settings"} onClose={() => setLayer(null)} />
          <LeaveConfirm open={layer === "leave"} onClose={() => setLayer(null)} />
        </>
      )}
    </>
  );
}

const Rule = () => <div aria-hidden className="mx-2.5 my-1.5 border-t border-line" />;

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
  /* con el dedo (tableta), filas de 44: cada una es su propia zona, sin capas
     que se pisen entre filas */
  const cls =
    "group pressable flex h-10 w-full items-center justify-between gap-3 rounded-control px-2.5 text-left text-sub font-medium text-content transition-colors hover:bg-fill hover:text-paper [@media(pointer:coarse)]:h-11";
  const inner = (
    <>
      {children}
      <span className="text-content-muted transition-colors group-hover:text-paper">
        <SettingsIcon name={icon} />
      </span>
    </>
  );
  if (href?.startsWith("mailto:"))
    return (
      <a href={href} onClick={onPress} className={cls}>
        {inner}
      </a>
    );
  return href ? (
    <Link href={href} onClick={onPress} className={cls}>
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={onPress} className={cls}>
      {inner}
    </button>
  );
}

function GoogleMark() {
  return (
    <svg width="12" height="12" viewBox="0 0 18 18" aria-hidden>
      <path
        fill="#4285F4"
        d="M17.6 9.2c0-.6-.1-1.2-.2-1.8H9v3.4h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.4 0 4.5-.8 6-2.2l-2.9-2.2c-.8.5-1.8.9-3.1.9-2.4 0-4.4-1.6-5.1-3.8H.9v2.3A9 9 0 0 0 9 18z"
      />
      <path
        fill="#FBBC05"
        d="M3.9 10.7a5.4 5.4 0 0 1 0-3.4V5H.9a9 9 0 0 0 0 8l3-2.3z"
      />
      <path
        fill="#EA4335"
        d="M9 3.6c1.3 0 2.5.5 3.4 1.3l2.6-2.6A9 9 0 0 0 .9 5l3 2.3C4.6 5.2 6.6 3.6 9 3.6z"
      />
    </svg>
  );
}
