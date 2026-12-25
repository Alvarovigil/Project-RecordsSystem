"use client";

import Avatar from "@/components/ui/Avatar";
import RetryImg from "@/components/ui/RetryImg";
import Verified from "@/components/ui/Verified";
import type { Profile, ProfileStats } from "@/lib/data/types";

/**
 * La cabecera de una persona: el fondo con sus portadas, la cara, el nombre,
 * la frase y las cifras.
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
}: {
  profile: Pick<Profile, "displayName" | "username" | "avatarUrl" | "bio" | "verified">;
  backdrop: string | null;
  stats: ProfileStats | null;
  /** dentro del formulario: un poco más bajo, y el nombre no es el título de nada */
  preview?: boolean;
}) {
  const Name = preview ? "p" : "h1";
  return (
    <>
      <div className={`ground-edge relative w-full overflow-hidden ${preview ? "h-44" : "h-[26svh] max-h-[230px]"}`}>
        {backdrop ? (
          <RetryImg src={backdrop} alt="" className="h-full w-full scale-125 object-cover blur-2xl" />
        ) : (
          <div className="h-full w-full bg-fill-subtle" />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(to bottom," +
              "rgba(10,10,10,0.45) 0%," +
              "rgba(10,10,10,0.30) 30%," +
              "rgba(10,10,10,0.48) 55%," +
              "rgba(10,10,10,0.80) 76%," +
              "rgba(10,10,10,0.95) 90%," +
              "#0a0a0a 100%)",
          }}
        />
      </div>

      <div className="relative -mt-[86px] px-5 text-center sm:px-6">
        <div className="mx-auto w-[132px]">
          <Avatar name={profile.displayName || "?"} handle={profile.username} src={profile.avatarUrl} size="xl" />
        </div>
        <Name className="mt-3.5 flex items-center justify-center gap-2 text-title font-medium text-paper">
          <span className="truncate">{profile.displayName || "…"}</span>
          {profile.verified && (
            <span className="shrink-0 text-accent">
              <Verified size={18} />
            </span>
          )}
        </Name>
        <p className="mono mt-1 truncate text-sub text-content-muted">@{profile.username}</p>
        {profile.bio && (
          <p className="mx-auto mt-3 max-w-[46ch] whitespace-normal break-words text-sub leading-relaxed text-content-secondary">
            {profile.bio}
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
          <span className="flex items-center gap-x-5 whitespace-nowrap">
            <Stat n={stats?.records} label="discos" />
            <Stat n={stats?.lists} label="racks" />
          </span>
          <span className="flex items-center gap-x-5 whitespace-nowrap">
            <Stat n={stats?.followers} label="seguidores" />
            <Stat n={stats?.following} label="siguiendo" />
          </span>
        </div>
      </div>
    </>
  );
}

function Stat({ n, label }: { n?: number; label: string }) {
  return (
    <span>
      <span className="text-body font-semibold text-paper">{n ?? "—"}</span>{" "}
      <span className="text-sub text-content-muted">{label}</span>
    </span>
  );
}
