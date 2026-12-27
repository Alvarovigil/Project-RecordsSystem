"use client";

import Avatar from "@/components/ui/Avatar";
import RetryImg from "@/components/ui/RetryImg";
import Verified from "@/components/ui/Verified";
import type { Profile, ProfileStats } from "@/lib/data/types";

/**
 * La cabecera de una persona: una caja, como las de sus discos, partida en
 * celdas. Quién es, cuánta gente, y debajo las secciones de su perfil.
 *
 * Aparte de la pantalla del perfil para que «Editar perfil» pueda enseñar al
 * lado cómo queda lo que se está escribiendo con la misma pieza, y no con una
 * copia que un día deja de parecerse.
 */
export default function ProfileHero({
  profile,
  backdrop,
  stats,
  preview = false,
  onPeople,
  back,
  primary,
  corner,
  views,
}: {
  profile: Pick<Profile, "displayName" | "username" | "avatarUrl" | "bio" | "verified">;
  backdrop: string | null;
  stats: ProfileStats | null;
  /** dentro del formulario: una columna, y el nombre no es el título de nada */
  preview?: boolean;
  /** abrir su gente desde las cifras */
  onPeople?: (which: "followers" | "following") => void;
  /** la vuelta atrás, si se ha entrado desde algún sitio */
  back?: React.ReactNode;
  /** lo que se hace con esta persona: seguirla, o editarte */
  primary?: React.ReactNode;
  /** lo de menos peso, en la esquina */
  corner?: React.ReactNode;
  /** las secciones, en la fila de abajo */
  views?: React.ReactNode;
}) {
  const Name = preview ? "p" : "h1";
  return (
    <div className={`relative ${preview ? "px-6 pt-6" : ""}`}>
      {/* Sus portadas, difuminadas. Nace y muere en el fondo de la página
          (globals.css, `person-ground`): sin borde en ningún lado. */}
      {backdrop && (
        <div aria-hidden className={`person-ground ${preview ? "inset-x-0 top-0" : "left-1/2 w-screen -translate-x-1/2"}`}>
          <RetryImg src={backdrop} alt="" className="h-full w-full scale-125 object-cover blur-3xl" />
        </div>
      )}

      <div className="relative border border-line">
        <div className={preview ? "" : "sm:flex"}>
          <div className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-5">
              {back}
              <div
                className={`flex min-w-0 items-center gap-3.5 sm:order-none sm:flex-1 sm:basis-0 ${
                  back ? "order-3 basis-full" : "flex-1"
                }`}
              >
                <Avatar name={profile.displayName || "?"} handle={profile.username} src={profile.avatarUrl} size="lg" />
                <div className="min-w-0">
                  <Name className="flex min-w-0 items-center gap-2 text-title font-medium text-paper lg:text-display">
                    <span className="line-clamp-2 break-words">{profile.displayName || "…"}</span>
                    {profile.verified && (
                      <span className="shrink-0 text-accent">
                        <Verified size={18} />
                      </span>
                    )}
                  </Name>
                  <p className="mt-0.5 truncate text-sub text-content-muted">@{profile.username}</p>
                </div>
              </div>
              {primary && (
                <div className="order-4 basis-full sm:order-none sm:min-w-[8.5rem] sm:basis-auto">{primary}</div>
              )}
              {corner && <div className="order-2 ml-auto sm:order-none sm:ml-0">{corner}</div>}
            </div>
            {profile.bio && (
              <p className="mt-5 max-w-[60ch] break-words text-sub leading-relaxed text-content-secondary">{profile.bio}</p>
            )}
          </div>

          <div
            className={`grid divide-x divide-line border-t border-line ${
              preview ? "grid-cols-4" : "grid-cols-2 sm:w-52 sm:shrink-0 sm:border-l sm:border-t-0 lg:w-80"
            }`}
          >
            {preview && (
              <>
                <Stat n={stats?.records} label={stats?.records === 1 ? "disco" : "discos"} />
                <Stat n={stats?.lists} label={stats?.lists === 1 ? "rack" : "racks"} />
              </>
            )}
            <Stat
              n={stats?.followers}
              label={stats?.followers === 1 ? "seguidor" : "seguidores"}
              onClick={onPeople && (() => onPeople("followers"))}
            />
            <Stat n={stats?.following} label="siguiendo" onClick={onPeople && (() => onPeople("following"))} />
          </div>
        </div>
        {views && <div className="border-t border-line">{views}</div>}
      </div>
    </div>
  );
}

/** Una cifra en su celda. Las de gente se abren. */
function Stat({ n, label, onClick }: { n?: number; label: string; onClick?: () => void }) {
  const cls = "flex min-w-0 flex-col items-center justify-center gap-1 px-2 py-4";
  const body = (
    <>
      <span className="text-title tabular-nums text-paper lg:text-display">{n ?? "—"}</span>
      <span className="truncate text-caption text-content-muted sm:text-sub">{label}</span>
    </>
  );
  if (!onClick) return <div className={cls}>{body}</div>;
  return (
    <button onClick={onClick} className={`${cls} transition-colors hover:bg-fill-subtle`}>
      {body}
    </button>
  );
}
