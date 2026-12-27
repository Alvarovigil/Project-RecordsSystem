"use client";

import Avatar from "@/components/ui/Avatar";
import RetryImg from "@/components/ui/RetryImg";
import Verified from "@/components/ui/Verified";
import type { Profile, ProfileStats } from "@/lib/data/types";
import Ruled, { RuledRow } from "./Ruled";

/**
 * La cabecera de una persona, como la ficha de un archivo: la cara y el nombre
 * a la izquierda, y debajo columnas con su filete.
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
  /** la columna «Ver» */
  views?: React.ReactNode;
}) {
  const Name = preview ? "p" : "h1";
  const people = (which: "followers" | "following", label: string) => {
    const row = <RuledRow label={label} value={stats?.[which] ?? "—"} />;
    if (!onPeople) return row;
    return (
      <button onClick={() => onPeople(which)} className="block w-full text-left transition-opacity hover:opacity-70">
        {row}
      </button>
    );
  };
  return (
    <div className={`relative ${preview ? "px-6 pt-6" : ""}`}>
      {/* Sus portadas, difuminadas. Nace y muere en el fondo de la página
          (globals.css, `person-ground`): sin borde en ningún lado. */}
      {backdrop && (
        <div aria-hidden className={`person-ground ${preview ? "inset-x-0 top-0" : "left-1/2 w-screen -translate-x-1/2"}`}>
          <RetryImg src={backdrop} alt="" className="h-full w-full scale-125 object-cover blur-3xl" />
        </div>
      )}

      <div className="relative flex flex-wrap items-center gap-x-3 gap-y-5">
        {back}
        <div
          className={`flex min-w-0 items-center gap-3.5 sm:order-none sm:flex-1 sm:basis-0 ${
            back ? "order-3 basis-full" : "flex-1"
          }`}
        >
          <Avatar name={profile.displayName || "?"} handle={profile.username} src={profile.avatarUrl} size="lg" />
          <Name className="flex min-w-0 items-center gap-2 text-title font-medium text-paper sm:text-display">
            <span className="line-clamp-2 break-words">{profile.displayName || "…"}</span>
            {profile.verified && (
              <span className="shrink-0 text-accent">
                <Verified size={18} />
              </span>
            )}
          </Name>
        </div>
        {primary && <div className="order-4 basis-full sm:order-none sm:min-w-[8.5rem] sm:basis-auto">{primary}</div>}
        {corner && <div className="order-2 ml-auto sm:order-none sm:ml-0">{corner}</div>}
      </div>

      <div className={`relative mt-7 grid gap-x-6 gap-y-8 ${preview ? "" : "sm:mt-10 sm:grid-cols-2 lg:grid-cols-4"}`}>
        <Ruled title="Info">
          {profile.bio && (
            <p className="whitespace-normal break-words pb-2 pt-3 text-sub leading-relaxed text-paper">{profile.bio}</p>
          )}
          <RuledRow label="Usuario" value={`@${profile.username}`} />
          {preview && (
            <>
              <RuledRow label="Discos" value={stats?.records ?? "—"} />
              <RuledRow label="Racks" value={stats?.lists ?? "—"} />
            </>
          )}
          {people("followers", "Seguidores")}
          {people("following", "Siguiendo")}
        </Ruled>
        {views}
      </div>
    </div>
  );
}
