"use client";

import { TOUR_EVENT } from "@/lib/site";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Page } from "@/components/app/AppShell";
import Avatar from "@/components/ui/Avatar";
import EditProfileSheet from "@/components/community/EditProfileSheet";
import Confirm from "@/components/ui/Confirm";
import DeleteAccountSheet from "@/components/app/DeleteAccountSheet";
import { clearLocalCopies } from "@/lib/copy";
import { useSession } from "@/hooks/useSession";
import { useInstall } from "@/hooks/useInstall";
import { useLibrary } from "@/hooks/useLibrary";
import { useHydrated } from "@/hooks/useHydrated";
import { useToast } from "@/components/ui/Toast";
import ImportSheet from "@/components/import/ImportSheet";
import BlockedSheet from "@/components/safety/BlockedSheet";
import { useSocial } from "@/hooks/useSocial";
import { useRepository } from "@/hooks/useRepository";
import { useImport } from "@/hooks/useImport";
import { progressText } from "@/lib/import-text";
import { collectionCsv } from "@/lib/export-csv";
import { publicUrl, saveFile } from "@/lib/platform";
import type { Profile } from "@/lib/data/types";

/**
 * Ajustes: la cuenta, no la persona.
 *
 * Esta pantalla y «Editar perfil» pedían lo mismo — nombre, usuario y bio — en
 * dos sitios distintos: una hoja en el perfil y un formulario aquí. Dos
 * formularios para un dato son dos sitios donde arreglarlo y uno donde
 * olvidarse de hacerlo, y ya habían empezado a separarse (aquí no se podía
 * cambiar la foto).
 *
 * Así que el perfil se edita en un solo sitio, y desde aquí se llega a él. Lo
 * que queda es lo que de verdad es de la cuenta y no de la persona: con qué
 * has entrado, en qué dispositivo estás, y la puerta de salida.
 */
export default function SettingsPage() {
  const { available, loading, user, profile, signInWithGoogle, signOut } = useSession();
  const { standalone } = useInstall();
  const [editing, setEditing] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [importing, setImporting] = useState(false);
  const [blockedOpen, setBlockedOpen] = useState(false);
  const social = useSocial();
  const imports = useImport();
  const router = useRouter();
  const [me, setMe] = useState<Profile | null>(null);

  const shown = me ?? profile;

  const lib = useLibrary();
  const toast = useToast();
  // la biblioteca se lee de este dispositivo: el servidor no la tiene
  const hydrated = useHydrated();
  const libReady = hydrated && lib.ready;
  const count = hydrated ? lib.releases.length : 0;
  const repo = useRepository();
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
    const csv = collectionCsv(lib.releases, racksOf, (id) => publicUrl(`/disco/${id}`), wished, copies);
    const day = new Date().toISOString().slice(0, 10);
    saveFile(`rackr-coleccion-${day}.csv`, new Blob([csv], { type: "text/csv;charset=utf-8" }));
    toast.show(`${count} ${count === 1 ? "disco exportado" : "discos exportados"}`);
  };

  return (
    <Page width="narrow">
      <h1 className="text-display font-medium text-paper">Ajustes</h1>

      {!available ? (
        <p className="mt-8 text-sub text-content-muted">
          Sin base de datos configurada, tu colección vive solo en este navegador.
        </p>
      ) : loading ? null : !user ? (
        <div className="mt-8">
          <p className="text-body text-content-secondary">
            Entra para guardar tu colección y que otros puedan verla.
          </p>
          <button
            onClick={signInWithGoogle}
            className="pressable mt-5 flex h-12 items-center justify-center rounded-full bg-paper px-6 text-sub font-medium text-ink"
          >
            Entrar con Google
          </button>
        </div>
      ) : (
        <>
          {/**
           * Tú, tal y como se te ve.
           *
           * Una tarjeta con la cara, el nombre y el usuario antes que ninguna
           * opción: lo que se ajusta aquí es una cuenta que pertenece a
           * alguien, y enseñar a ese alguien es lo que evita la duda de «¿de
           * qué cuenta son estos ajustes?» cuando se tienen dos.
           */}
          {shown && (
            <div className="mt-7 flex items-center gap-4 rounded-lg bg-fill-subtle p-4">
              <Avatar
                name={shown.displayName}
                handle={shown.username}
                src={shown.avatarUrl}
                size="lg"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-body font-medium text-paper">{shown.displayName}</p>
                <p className="mono truncate text-sub text-content-muted">@{shown.username}</p>
              </div>
              <button
                onClick={() => setEditing(true)}
                className="pressable hit shrink-0 rounded-full bg-fill px-4 py-2 text-sub text-paper transition-colors hover:bg-fill-strong"
              >
                Editar
              </button>
            </div>
          )}

          <Group title="Tu perfil">
            {/* sin usuario todavía, el enlace iba a /u, que no existe */}
            <Row
              href={shown ? `/u/${shown.username}` : undefined}
              label="Ver mi perfil"
              note="Como lo ve todo el mundo"
              muted={!shown}
            />
            <Row onClick={() => setEditing(true)} label="Nombre, usuario y foto" note="Y tu bio" />
          </Group>

          <Group title="Tu colección">
            {/* desactivada sin discos, y diciendo por qué: una fila que no
                hace nada sin explicarlo parece rota */}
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
              muted={count === 0}
            />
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
          </Group>

          {(social.features?.recommendations || social.features?.safety) && (
            <Group title="Otras personas">
              {social.features.recommendations && <AcceptsRecommendations />}
              {social.features.safety && (
                <Row
                  onClick={() => setBlockedOpen(true)}
                  label="Personas bloqueadas"
                  note="Solo lo ves tú"
                />
              )}
            </Group>
          )}

          <Group title="La aplicación">
            <Row
              label="Cómo se está usando"
              note={standalone ? "Instalada en este dispositivo" : "En el navegador"}
              muted
            />
            {!standalone && (
              <Row href="/instalar" label="Instalar la app" note="Pantalla completa y arranque directo" />
            )}
            {/* It pointed at /#sobre, which redirects a signed-in visitor
                straight back to the shelf; the tour is what is useful here. */}
            <Row
              label="Cómo funciona"
              note="La presentación de Rackr, en cinco pantallas"
              onClick={() => window.dispatchEvent(new Event(TOUR_EVENT))}
            />
          </Group>

          <Group title="Cuenta">
            <Row label="Correo" note={user.email ?? "—"} muted />
            <Row onClick={() => setLeaving(true)} label="Cerrar sesión" danger />
            {/* lo exige Apple, y es lo justo: irse también es una función */}
            {shown && (
              <Row
                onClick={() => setDeletingAccount(true)}
                label="Borrar la cuenta"
                note="Para siempre, con todo lo tuyo"
                danger
              />
            )}
          </Group>

          <ImportSheet open={importing} onClose={() => setImporting(false)} />
          <BlockedSheet open={blockedOpen} onClose={() => setBlockedOpen(false)} />

          {shown && (
            <DeleteAccountSheet
              open={deletingAccount}
              onClose={() => setDeletingAccount(false)}
              handle={shown.username}
              onDeleted={async () => {
                clearLocalCopies(user.id);
                await signOut();
                router.replace("/");
              }}
            />
          )}

          {shown && (
            <EditProfileSheet
              open={editing}
              onClose={() => setEditing(false)}
              profile={shown}
              onSaved={setMe}
            />
          )}

          {/* Cerrar sesión en un teléfono es un botón al que se llega sin
              querer, y volver a entrar cuesta un viaje al selector de cuentas
              de Google. Una pregunta corta es más barata que ese viaje. */}
          <Confirm
            open={leaving}
            onClose={() => setLeaving(false)}
            title="¿Cerrar sesión?"
            body="Tu colección se queda guardada. Para volver a verla tendrás que entrar otra vez con Google."
            confirmLabel="Cerrar sesión"
            onConfirm={() => void signOut()}
          />
        </>
      )}
    </Page>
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
    <li>
      <button
        type="button"
        role="switch"
        aria-checked={on ?? false}
        disabled={on === null}
        onClick={() => void flip()}
        className="pressable flex w-full items-center gap-3 border-b border-line px-4 py-3.5 text-left transition-colors hover:bg-fill"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-body text-content">Recibir recomendaciones</span>
          <span className="block text-caption text-content-muted">Discos y racks, solo de la gente a la que sigues</span>
        </span>
        <span
          aria-hidden
          className={`flex h-[26px] w-[44px] shrink-0 items-center rounded-full p-[3px] transition-colors ${on ? "bg-paper" : "bg-fill-strong"}`}
        >
          <span
            className={`h-5 w-5 rounded-full transition-transform duration-200 ease-out ${on ? "translate-x-[18px] bg-ink" : "bg-content-muted"}`}
          />
        </span>
      </button>
    </li>
  );
}

/** un bloque de ajustes: título pequeño y una tarjeta con sus filas dentro */
function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-9">
      {/* un escalón por debajo del subtítulo de cada fila: así la etiqueta del
          grupo se lee como lo que encabeza y no como otra fila más */}
      <h2 className="label text-content-faint">{title}</h2>
      <ul className="mt-3 overflow-hidden rounded-lg bg-fill-subtle">{children}</ul>
    </section>
  );
}

/**
 * Una fila de ajustes.
 *
 * Tres formas y una sola maquetación: un enlace, un botón y un dato que solo
 * se lee. Se distinguen por si tienen flecha, no por cómo están escritas —
 * cuando cada fila se maqueta por su cuenta acaban con tres alturas distintas
 * en la misma tarjeta.
 */
function Row({
  label,
  note,
  href,
  onClick,
  danger = false,
  muted = false,
}: {
  label: string;
  note?: string;
  href?: string;
  onClick?: () => void;
  danger?: boolean;
  muted?: boolean;
}) {
  const inner = (
    <>
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-body ${danger ? "text-danger" : "text-content"}`}>
          {label}
        </span>
        {note && <span className="block truncate text-caption text-content-muted">{note}</span>}
      </span>
      {!muted && (
        <span aria-hidden className="shrink-0 text-content-faint">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path
              d="M5 2.5 L9.5 7 L5 11.5"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      )}
    </>
  );

  const cls =
    "flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors border-b border-line last:border-b-0";

  return (
    <li className="last:border-b-0">
      {href ? (
        <Link href={href} className={`pressable hover:bg-fill ${cls}`}>
          {inner}
        </Link>
      ) : onClick ? (
        <button onClick={onClick} className={`pressable hover:bg-fill ${cls}`}>
          {inner}
        </button>
      ) : (
        <div className={cls}>{inner}</div>
      )}
    </li>
  );
}
