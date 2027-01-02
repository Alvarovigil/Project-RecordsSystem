"use client";

import { type ReactNode, useState } from "react";
import dynamic from "next/dynamic";
import { Page } from "@/components/app/AppShell";
import BackButton from "@/components/ui/BackButton";
import Avatar from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import Sheet from "@/components/ui/Sheet";
import EditProfileSheet from "@/components/community/EditProfileSheet";
import { useProfileDraft } from "@/components/community/ProfileFields";
import SettingsFrame from "@/components/settings/SettingsFrame";
import { SettingsLoadingDesk, SettingsLoadingPhone, YouLoading } from "@/components/settings/SettingsLoading";
import SettingsPane, { Group, LeaveConfirm, Row, SECTIONS, type SectionId } from "@/components/settings/SettingsPanes";
import SettingsIcon from "@/components/settings/icons";
import { useDevice } from "@/hooks/useDevice";
import { knownProfile, useSession } from "@/hooks/useSession";
import type { Profile } from "@/lib/data/types";
import { opensPanel } from "@/lib/panel-accounts";

// solo la baja quien la abre
const ContactSheet = dynamic(() => import("@/components/settings/ContactSheet"), { ssr: false });

/** aquí la ayuda va en su propia fila, así que «La aplicación» no la anuncia */
const PHONE_NOTES: Partial<Record<SectionId, string>> = { app: "Instalarla, micrófono y cómo funciona" };

/**
 * Ajustes, con su dirección.
 *
 * En un ordenador lo normal es abrirlos en su ventana, desde el menú de tu
 * cuenta; aquí se ve lo mismo sin la ventana. En el teléfono es una lista
 * corta de secciones, y cada una se abre en su hoja: antes eran veinte filas
 * seguidas en una sola pantalla.
 */
export default function SettingsPage() {
  const { available, loading, user, profile, signInWithGoogle } = useSession();
  const { isPhone, measured } = useDevice();
  const [saved, setSaved] = useState<Profile | null>(null);
  const shown = saved ?? profile ?? knownProfile();

  if (available && !loading && user && measured && !isPhone)
    return (
      <Page width="content">
        <Desktop profile={shown} onSaved={setSaved} />
      </Page>
    );

  // hasta saber quién eres y dónde: las dos formas, y elige el CSS
  if (available && (loading || !measured))
    return (
      <>
        <div className={measured ? (isPhone ? "hidden" : "") : "max-md:hidden"}>
          <Page width="content">
            <DeskBox>
              <SettingsLoadingDesk />
            </DeskBox>
          </Page>
        </div>
        <div className={measured ? (isPhone ? "" : "hidden") : "md:hidden"}>
          <Page width="narrow">
            <Heading />
            <SettingsLoadingPhone />
          </Page>
        </div>
      </>
    );

  return (
    <Page width="narrow" bar={{ title: "Ajustes", back: {} }}>
      <Heading />

      {!available ? (
        <p className="mt-8 text-sub text-content-muted">
          Sin base de datos configurada, tu colección vive solo en este navegador.
        </p>
      ) : !user ? (
        <div className="mt-8">
          <p className="mb-5 text-body text-content-secondary">
            Entra para guardar tu colección y que otros puedan verla.
          </p>
          <Button size="lg" variant="primary" onClick={() => void signInWithGoogle()}>
            Entrar con Google
          </Button>
        </div>
      ) : (
        <Phone profile={shown} onSaved={setSaved} />
      )}
    </Page>
  );
}

function Heading() {
  return (
    <div className="flex items-center gap-3">
      {/* en el teléfono no hay barra de arriba: sin esto no se podía volver */}
      <BackButton className="-ml-1 shrink-0 md:hidden" />
      <h1 className="text-display font-medium text-paper">Ajustes</h1>
    </div>
  );
}

function DeskBox({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[860px] border border-line" style={{ height: "min(680px, calc(100dvh - 9rem))" }}>
      {children}
    </div>
  );
}

function Desktop({ profile, onSaved }: { profile: Profile | null; onSaved: (p: Profile) => void }) {
  const form = useProfileDraft(profile, true, onSaved);
  return (
    <DeskBox>
      <SettingsFrame profile={profile} form={form} />
    </DeskBox>
  );
}

function Phone({ profile, onSaved }: { profile: Profile | null; onSaved: (p: Profile) => void }) {
  const { user } = useSession();
  const [at, setAt] = useState<SectionId | null>(null);
  /** la última abierta: la hoja sigue enseñándola mientras se va */
  const [last, setLast] = useState<SectionId>("privacidad");
  const [leaving, setLeaving] = useState(false);
  const [writing, setWriting] = useState(false);
  const [wrote, setWrote] = useState(false);
  const show = (id: SectionId) => {
    setAt(id);
    if (id !== "perfil") setLast(id);
  };
  const close = () => setAt(null);
  return (
    <>
      {/* tú, antes que ninguna opción: es la respuesta a «¿de qué cuenta son
          estos ajustes?» cuando se tienen dos */}
      {!profile && <YouLoading />}
      {profile && (
        <button
          type="button"
          onClick={() => show("perfil")}
          className="pressable mt-7 flex w-full items-center gap-4 rounded-lg bg-fill-subtle p-4 text-left"
        >
          <Avatar name={profile.displayName} handle={profile.username} src={profile.avatarUrl} size="lg" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-body font-medium text-paper">{profile.displayName}</span>
            <span className="block truncate text-sub text-content-muted">@{profile.username}</span>
          </span>
          <span className="shrink-0 rounded-full bg-fill px-4 py-2 text-sub text-paper">Editar</span>
        </button>
      )}

      <div className="mt-6">
        <Group>
          {SECTIONS.filter((s) => s.id !== "perfil").map((s) => (
            <Row
              key={s.id}
              icon={<SettingsIcon name={s.id} />}
              label={s.label}
              note={PHONE_NOTES[s.id] ?? s.note}
              onClick={() => show(s.id)}
            />
          ))}
          <Row
            icon={<SettingsIcon name="escribir" />}
            label="Ayuda y contacto"
            note="Un fallo, una duda o una idea"
            onClick={() => {
              setWrote(true);
              setWriting(true);
            }}
          />
          {opensPanel(user?.id) && (
            <Row
              icon={<SettingsIcon name="panel" />}
              label="Panel de administración"
              note="Mensajes, denuncias y personas"
              href="/admin"
            />
          )}
        </Group>
      </div>
      <div className="mt-6 flex justify-center">
        <Button variant="ghost" onClick={() => setLeaving(true)}>
          Cerrar sesión
        </Button>
      </div>

      <Sheet
        open={at !== null && at !== "perfil"}
        onClose={close}
        title={SECTIONS.find((s) => s.id === last)?.label}
        size="tall"
        done
      >
        <div className="px-4 pb-6 pt-5">
          <SettingsPane id={last} profile={profile} onLeave={close} />
        </div>
      </Sheet>
      {profile && (
        <EditProfileSheet open={at === "perfil"} onClose={close} profile={profile} onSaved={onSaved} />
      )}
      {wrote && <ContactSheet open={writing} onClose={() => setWriting(false)} />}
      <LeaveConfirm open={leaving} onClose={() => setLeaving(false)} />
    </>
  );
}
