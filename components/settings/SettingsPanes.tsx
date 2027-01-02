"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import LayerLink from "@/components/ui/LayerLink";
import Button from "@/components/ui/Button";
import Confirm from "@/components/ui/Confirm";
import Segmented from "@/components/ui/Segmented";
import SwitchRow from "@/components/ui/SwitchRow";
import { useToast } from "@/components/ui/Toast";
import DeleteAccountSheet from "@/components/app/DeleteAccountSheet";
import ProfileFields, { type ProfileDraft } from "@/components/community/ProfileFields";
import ImportSheet from "@/components/import/ImportSheet";
import NotificationSettings from "@/components/notifications/NotificationSettings";
import BlockedList from "@/components/safety/BlockedList";
import ShareSheet from "@/components/ShareSheet";
import { useDevice } from "@/hooks/useDevice";
import { useHydrated } from "@/hooks/useHydrated";
import { useImport } from "@/hooks/useImport";
import { useInstall } from "@/hooks/useInstall";
import { useLibrary } from "@/hooks/useLibrary";
import { useRepository } from "@/hooks/useRepository";
import { useSession } from "@/hooks/useSession";
import { useSocial } from "@/hooks/useSocial";
import { clearLocalCopies } from "@/lib/copy";
import { collectionCsv } from "@/lib/export-csv";
import { progressText } from "@/lib/import-text";
import { LISTENING } from "@/lib/listening";
import { canUseMicrophone, microphonePermission, publicUrl, saveFile } from "@/lib/platform";
import { readRecents, writeRecents } from "@/lib/recent-searches";
import { SITE_NAME, SITE_URL, TOUR_EVENT } from "@/lib/site";
import { VISIBILITY } from "@/lib/visibility";
import type { ListVisibility, Profile } from "@/lib/data/types";

// solo la baja quien la abre
const ContactSheet = dynamic(() => import("./ContactSheet"), { ssr: false });

/**
 * Lo que hay en Ajustes, por secciones.
 *
 * Las mismas en los tres sitios donde se ven: la ventana que abre el menú de tu
 * cuenta, la página /ajustes en un ordenador, y una hoja por sección en el
 * teléfono. Quien las enseña pone el marco; aquí solo está lo de dentro.
 */
export type SectionId = "perfil" | "privacidad" | "avisos" | "coleccion" | "app" | "cuenta";

export const SECTIONS: { id: SectionId; label: string; note: string }[] = [
  { id: "perfil", label: "Perfil", note: "Foto, nombre y usuario" },
  { id: "privacidad", label: "Privacidad", note: "Quién ve tus discos y quién te escribe" },
  { id: "avisos", label: "Notificaciones", note: "De qué quieres enterarte" },
  { id: "coleccion", label: "Tus discos", note: "Traerlos o llevártelos" },
  { id: "app", label: "La aplicación", note: "Instalarla, micrófono y ayuda" },
  { id: "cuenta", label: "Cuenta", note: "Correo y cerrar sesión" },
];

export default function SettingsPane({
  id,
  profile,
  form,
  onLeave,
}: {
  id: SectionId;
  profile: Profile | null;
  /** en el teléfono el perfil se edita en su propia hoja */
  form?: ProfileDraft;
  /** se va a otra pantalla: quien lo enseña se cierra */
  onLeave?: () => void;
}) {
  switch (id) {
    case "perfil":
      return form ? <ProfilePane form={form} profile={profile} onLeave={onLeave} /> : null;
    case "privacidad":
      return <PrivacyPane onLeave={onLeave} />;
    case "avisos":
      return <NotificationSettings onNavigate={onLeave} bare />;
    case "coleccion":
      return <CollectionPane />;
    case "app":
      return <AppPane onLeave={onLeave} />;
    case "cuenta":
      return <AccountPane profile={profile} />;
  }
}

function ProfilePane({ form, profile, onLeave }: { form: ProfileDraft; profile: Profile | null; onLeave?: () => void }) {
  const [sharing, setSharing] = useState(false);
  return (
    <>
      <ProfileFields form={form} />
      {profile?.username && (
        <Group title="Tu página">
          <Row href={`/u/${profile.username}`} onNavigate={onLeave} label="Ver mi perfil" note="Como lo ve todo el mundo" />
          <Row onClick={() => setSharing(true)} label="Compartir mi perfil" note="Una imagen o el enlace" />
        </Group>
      )}
      {profile?.username && (
        <ShareSheet
          open={sharing}
          onClose={() => setSharing(false)}
          image={`/api/share/profile?user=${encodeURIComponent(profile.username)}`}
          link={`${SITE_URL}/u/${profile.username}`}
          title={`${profile.displayName} en ${SITE_NAME}`}
          filename={`${profile.username}.png`}
        />
      )}
    </>
  );
}

function PrivacyPane({ onLeave }: { onLeave?: () => void }) {
  const lib = useLibrary();
  const social = useSocial();
  // solo la colección y los deseos: cada rack lo elige desde el propio rack
  const fixed = lib.lists.filter((l) => l.kind !== "custom" && !l.sharedBy);
  return (
    <>
      {fixed.length > 0 && (
        <Group title="Quién puede verlo" plain>
          {fixed.map((l) => (
            <li key={l.id} className="rounded-lg bg-fill-subtle p-4">
              <p className="text-body text-content">{l.title}</p>
              <p className="mt-0.5 min-h-[2lh] text-caption text-content-muted sm:min-h-0">{VISIBILITY[l.visibility].help}</p>
              <Segmented
                size="sm"
                className="mt-3 w-full [&>button]:flex-1 [&>button]:px-2"
                segments={(Object.keys(VISIBILITY) as ListVisibility[]).map((v) => ({
                  value: v,
                  label: VISIBILITY[v].short,
                }))}
                value={l.visibility}
                onChange={(v) => v !== l.visibility && void lib.setListVisibility(l.id, v)}
              />
            </li>
          ))}
          <li className="text-caption text-content-muted">En cada rack se elige aparte, desde el propio rack.</li>
        </Group>
      )}
      {social.features?.recommendations && (
        <Group title="Quién te escribe">
          <AcceptsRecommendations />
        </Group>
      )}
      {social.features?.safety && (
        <Group title="Personas bloqueadas" plain>
          <li>
            <BlockedList onNavigate={onLeave} />
          </li>
        </Group>
      )}
    </>
  );
}

function CollectionPane() {
  const lib = useLibrary();
  const repo = useRepository();
  const toast = useToast();
  const imports = useImport();
  const [importing, setImporting] = useState(false);
  // la biblioteca se lee de este dispositivo: el servidor no la tiene
  const hydrated = useHydrated();
  const libReady = hydrated && lib.ready;
  // los tuyos: lo que hay en los racks de otros no es tuyo que exportar
  const count = hydrated ? lib.own.length : 0;
  /** la colección entera, como hoja de cálculo: la puerta de salida */
  const exportCollection = async () => {
    let copies: Awaited<ReturnType<typeof repo.copies>>;
    try {
      copies = await repo.copies();
    } catch {
      // sin tus notas parecería entera y no lo estaría
      toast.show("No se ha podido exportar. Inténtalo otra vez.");
      return;
    }
    const holding = (id: string) => lib.lists.filter((l) => lib.idsOf(l.id).includes(id));
    const racksOf = (id: string) => holding(id).filter((l) => l.kind === "custom").map((l) => l.title);
    const wished = (id: string) => holding(id).some((l) => l.kind === "wishlist");
    const csv = collectionCsv(lib.own, racksOf, (id) => publicUrl(`/disco/${id}`), wished, copies);
    const day = new Date().toISOString().slice(0, 10);
    saveFile(`rackr-coleccion-${day}.csv`, new Blob([csv], { type: "text/csv;charset=utf-8" }));
    toast.show(`${count} ${count === 1 ? "disco exportado" : "discos exportados"}`);
  };

  return (
    <Group>
      {imports.available && (
        <Row
          onClick={() => setImporting(true)}
          label="Traer discos"
          note={
            imports.status?.state === "running"
              ? `${imports.halted ? "Parada" : "Trayendo"}: ${progressText(imports.status)}`
              : "Desde otra web, con su archivo"
          }
        />
      )}
      {/* desactivada sin discos, y diciendo por qué: una fila que no hace
          nada sin explicarlo parece rota */}
      <Row
        onClick={count > 0 ? exportCollection : undefined}
        label="Exportar a una hoja de cálculo"
        note={
          !libReady
            ? "Cargando tu colección…"
            : count > 0
              ? `${count} ${count === 1 ? "disco" : "discos"}, con sus racks y deseos`
              : "Añade discos para poder exportarlos"
        }
      />
      <ImportSheet open={importing} onClose={() => setImporting(false)} />
    </Group>
  );
}

function AppPane({ onLeave }: { onLeave?: () => void }) {
  const { standalone } = useInstall();
  const { user } = useSession();
  const { isPhone } = useDevice();
  const [writing, setWriting] = useState(false);
  const [seen, setSeen] = useState(false);
  return (
    <>
      <Group>
        {standalone ? (
          <Row label="Instalada en este dispositivo" />
        ) : (
          <Row href="/instalar" onNavigate={onLeave} label="Instalar la app" note="Pantalla completa y arranque directo" />
        )}
        {LISTENING && <Microphone />}
        <SearchHistory />
      </Group>
      <Group title="Ayuda">
        <Row
          label="Cómo funciona"
          note="La presentación de Rackr, en cinco pantallas"
          onClick={() => {
            onLeave?.();
            window.dispatchEvent(new Event(TOUR_EVENT));
          }}
        />
        {/* en el teléfono tiene su fila en la lista de Ajustes */}
        {user && !isPhone && (
          <Row
            label="Ayuda y contacto"
            note="Un problema, una duda o una idea"
            onClick={() => {
              setSeen(true);
              setWriting(true);
            }}
          />
        )}
      </Group>
      {seen && <ContactSheet open={writing} onClose={() => setWriting(false)} />}
    </>
  );
}

function AccountPane({ profile }: { profile: Profile | null }) {
  const { user, signOut } = useSession();
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  if (!user) return null;
  return (
    <>
      <Group>
        <Row label="Correo" note={user.email ?? "—"} />
        <Row onClick={() => setLeaving(true)} label="Cerrar sesión" />
      </Group>
      {/* lo exige Apple, y es lo justo: irse también es una función */}
      {profile && (
        <div className="mt-8 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-body text-content">Borrar la cuenta</p>
            <p className="text-caption text-content-muted">Para siempre, con todo lo tuyo</p>
          </div>
          <Button size="sm" variant="danger" onClick={() => setDeleting(true)}>
            Borrar
          </Button>
        </div>
      )}
      <LeaveConfirm open={leaving} onClose={() => setLeaving(false)} />
      {profile && (
        <DeleteAccountSheet
          open={deleting}
          onClose={() => setDeleting(false)}
          handle={profile.username}
          onDeleted={async () => {
            clearLocalCopies(user.id);
            await signOut();
            router.replace("/");
          }}
        />
      )}
    </>
  );
}

/**
 * Cerrar sesión en un teléfono es un botón al que se llega sin querer, y
 * volver a entrar cuesta un viaje al selector de cuentas de Google. Una
 * pregunta corta es más barata que ese viaje.
 */
export function LeaveConfirm({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { signOut } = useSession();
  return (
    <Confirm
      open={open}
      onClose={onClose}
      title="¿Cerrar sesión?"
      body="Tu colección se queda guardada. Para volver a verla tendrás que entrar otra vez con Google."
      confirmLabel="Cerrar sesión"
      onConfirm={() => void signOut()}
    />
  );
}

/**
 * Si la gente a la que sigues puede recomendarte cosas.
 *
 * Cambia al tocarlo y vuelve atrás si no se ha guardado: un interruptor que se
 * queda donde no es, en algo que decide quién te escribe, es mentir.
 */
function AcceptsRecommendations() {
  const { repo } = useSocial();
  const toast = useToast();
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    repo
      .acceptsRecommendations()
      .then((v) => alive && setOn(v))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [repo]);

  const flip = async () => {
    if (on === null) return;
    setOn(!on);
    try {
      await repo.setAcceptsRecommendations(!on);
    } catch {
      setOn(on);
      toast.show("No se ha guardado. Inténtalo otra vez.", { tone: "error" });
    }
  };

  return (
    <SwitchRow
      label="Recibir recomendaciones"
      note="Discos y racks, solo de la gente a la que sigues"
      on={on}
      onFlip={() => void flip()}
    />
  );
}

/**
 * El micrófono, que solo usa «Sonando» para saber qué disco está puesto.
 *
 * El permiso lo guarda el navegador y desde aquí no se puede cambiar: se dice
 * cómo está y, si está bloqueado, dónde se arregla. Donde no se puede saber,
 * no hay fila.
 */
function Microphone() {
  const [state, setState] = useState<PermissionState | null>(null);
  useEffect(() => {
    if (!canUseMicrophone()) return;
    let alive = true;
    void microphonePermission().then((p) => alive && setState(p?.state ?? null));
    return () => {
      alive = false;
    };
  }, []);
  if (!state) return null;
  return (
    <Row
      label="Micrófono"
      note={
        state === "granted"
          ? "Permitido. Solo se usa en Sonando"
          : state === "denied"
            ? "Bloqueado. Se cambia en los permisos del navegador"
            : "Se pedirá al abrir Sonando"
      }
    />
  );
}

/** lo buscado se guarda en este aparato, y se borra desde aquí de una vez */
function SearchHistory() {
  const toast = useToast();
  const [n, setN] = useState(0);
  useEffect(() => setN(readRecents().length), []);
  if (n === 0) return null;
  return (
    <Row
      label="Borrar el historial de búsqueda"
      note="Solo está en este dispositivo"
      onClick={() => {
        writeRecents([]);
        setN(0);
        toast.show("Historial borrado");
      }}
    />
  );
}

/** un bloque de ajustes: título pequeño y una tarjeta con sus filas dentro */
export function Group({
  title,
  plain = false,
  children,
}: {
  title?: string;
  /** sin tarjeta: cada pieza trae la suya, o no la necesita */
  plain?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8 first:mt-0">
      {title && <h3 className="label mb-3 text-content-faint">{title}</h3>}
      <ul className={plain ? "space-y-3" : "overflow-hidden rounded-lg bg-fill-subtle"}>{children}</ul>
    </section>
  );
}

/**
 * Una fila de ajustes.
 *
 * Tres formas y una sola maquetación: un enlace, un botón y un dato que solo
 * se lee. Se distinguen por si tienen flecha, no por cómo están escritas.
 */
export function Row({
  label,
  note,
  icon,
  href,
  onClick,
  onNavigate,
}: {
  label: string;
  note?: string;
  icon?: React.ReactNode;
  href?: string;
  onClick?: () => void;
  onNavigate?: () => void;
}) {
  const inner = (
    <>
      {icon && <span className="shrink-0 text-content-secondary">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body text-content">{label}</span>
        {note && <span className="block truncate text-caption text-content-muted">{note}</span>}
      </span>
      {(href || onClick) && (
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden className="shrink-0 text-content-faint">
          <path d="M5 2.5 L9.5 7 L5 11.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </>
  );
  const cls = "flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors";
  const press = `pressable hover:bg-fill ${cls}`;
  return (
    <li className="border-b border-line last:border-b-0">
      {href ? (
        <LayerLink href={href} onNavigate={onNavigate} className={press}>
          {inner}
        </LayerLink>
      ) : onClick ? (
        <button type="button" onClick={onClick} className={press}>
          {inner}
        </button>
      ) : (
        <div className={cls}>{inner}</div>
      )}
    </li>
  );
}
