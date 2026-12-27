"use client";

import Skeleton from "@/components/ui/Skeleton";
import Avatar from "@/components/ui/Avatar";
import RetryImg from "@/components/ui/RetryImg";
import Verified from "@/components/ui/Verified";
import type { Profile, ProfileStats } from "@/lib/data/types";
import { Fact, FACTS, many } from "./Facts";

/** de qué es una colección, en dos palabras */
export type Taste = { genre: string; decade: number | null };

/**
 * La cabecera de una persona: quién es, en una línea; debajo, sus datos en una
 * frase; y al pie, las secciones de su perfil.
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
  onView,
  racks,
  taste,
  mine = false,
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
  /** los racks que se enseñan, cuando se saben */
  racks?: number;
  /** de qué es su colección; `undefined` mientras se averigua, `null` si no se sabe */
  taste?: Taste | null;
  /** es tu perfil: la frase te habla a ti */
  mine?: boolean;
  /** ir a una de sus secciones desde la frase */
  onView?: (view: "coleccion" | "racks") => void;
  /** abrir su gente desde la frase */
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
        <div className="px-4 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-7">
          {/* Quién es, en una línea: la foto y el nombre presentan, no ocupan. */}
          <div className="flex items-center gap-3">
            {back}
            <Avatar name={profile.displayName || "?"} handle={profile.username} src={profile.avatarUrl} size="md" />
            <div className="min-w-0 flex-1">
              <Name className="flex min-w-0 items-center gap-1.5 text-body font-medium leading-tight text-paper">
                <span className="truncate">{profile.displayName || "…"}</span>
                {profile.verified && (
                  <span className="shrink-0 text-accent">
                    <Verified size={15} />
                  </span>
                )}
              </Name>
              <p className="truncate text-sub text-content-muted">@{profile.username}</p>
            </div>
            {primary && <div className="hidden min-w-[8.5rem] shrink-0 sm:block">{primary}</div>}
            {corner && <div className="shrink-0">{corner}</div>}
          </div>

          <div className="mt-5 max-w-[60rem] sm:mt-7">
            <Intro preview={preview} stats={stats} racks={racks} taste={taste} mine={mine} onPeople={onPeople} onView={onView} />
            {profile.bio && (
              <p className="mt-3 max-w-[60ch] text-pretty break-words text-sub leading-relaxed text-content-secondary sm:mt-4">
                {profile.bio}
              </p>
            )}
            {primary && <div className="mt-5 sm:hidden">{primary}</div>}
          </div>
        </div>
        {views && <div className="border-t border-line">{views}</div>}
      </div>
    </div>
  );
}

/**
 * Sus datos, contados en una frase en vez de repartidos en casillas.
 *
 * Lo que es dato va en claro y se toca; lo que lo une, apagado. Así se lee de
 * corrido quién es, y de un vistazo cuánto.
 */
function Intro({
  preview,
  stats,
  racks,
  taste,
  mine,
  onPeople,
  onView,
}: {
  preview: boolean;
  stats: ProfileStats | null;
  racks?: number;
  taste?: Taste | null;
  mine: boolean;
  onPeople?: (which: "followers" | "following") => void;
  onView?: (view: "coleccion" | "racks") => void;
}) {
  // todo a la vez: una frase que crece mientras se lee empuja la página
  if (!stats || taste === undefined)
    return (
      <div aria-hidden className="space-y-3">
        <Skeleton className="h-7 w-4/5 lg:h-9" />
        <Skeleton className="h-7 w-3/5 lg:h-9" />
      </div>
    );
  const rackCount = racks ?? stats.lists;
  return (
    <p className={`${FACTS} ${preview ? "" : "lg:text-display"}`}>
      <Fact onClick={onView && (() => onView("coleccion"))}>{many(stats.records, "disco", "discos")}</Fact>
      {rackCount > 0 && (
        <>
          {" y "}
          <Fact onClick={onView && (() => onView("racks"))}>{many(rackCount, "rack", "racks")}</Fact>
        </>
      )}
      {taste && (
        <>
          {", sobre todo "}
          <Fact>{taste.genre}</Fact>
          {taste.decade && (
            <>
              {" y de la década de "}
              <Fact>{taste.decade}</Fact>
            </>
          )}
        </>
      )}
      .
      {/* un cero no presenta a nadie: la gente sale cuando la hay */}
      {stats.followers > 0 && (
        <>
          {" "}
          <Fact onClick={onPeople && (() => onPeople("followers"))}>
            {many(stats.followers, "seguidor", "seguidores")}
          </Fact>
          {stats.following === 0 && "."}
        </>
      )}
      {stats.following > 0 && (
        <>
          {stats.followers > 0 ? (mine ? " y sigues a " : " y sigue a ") : mine ? " Sigues a " : " Sigue a "}
          <Fact onClick={onPeople && (() => onPeople("following"))}>
            {many(stats.following, "persona", "personas")}
          </Fact>
          .
        </>
      )}
    </p>
  );
}
