"use client";

import Skeleton from "@/components/ui/Skeleton";
import Avatar from "@/components/ui/Avatar";
import RetryImg from "@/components/ui/RetryImg";
import Verified from "@/components/ui/Verified";
import type { Profile, ProfileStats } from "@/lib/data/types";
import { FRAME_GRID, FRAME_TEXT, FRAME_TITLE } from "./frame";

/** de qué es una colección, en dos palabras */
export type Taste = { genre: string; decade: number | null };

/**
 * La cabecera de una persona: una caja con el mismo reparto que las de sus
 * discos. Quién es, en la celda del título; al lado, sus datos en una frase; al
 * pie, las secciones de su perfil.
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
        {back && <div className="absolute left-3 top-3 z-[1] sm:left-4 sm:top-4">{back}</div>}
        {corner && <div className="absolute right-3 top-3 z-[1] sm:right-4 sm:top-4">{corner}</div>}

        <div className={`${FRAME_GRID} ${preview ? "" : "sm:grid-cols-4 sm:items-center"}`}>
          <div className={preview ? "flex flex-col items-center text-center" : FRAME_TEXT}>
            <Avatar name={profile.displayName || "?"} handle={profile.username} src={profile.avatarUrl} size="lg" />
            <Name className={`${FRAME_TITLE} mt-4 flex max-w-full items-center gap-1.5`}>
              <span className="line-clamp-3 min-w-0 break-words">{profile.displayName || "…"}</span>
              {profile.verified && (
                <span className="shrink-0 text-accent">
                  <Verified size={16} />
                </span>
              )}
            </Name>
            <p className="mt-1 max-w-full truncate text-sub text-content-muted">@{profile.username}</p>
            {primary && <div className="mt-5 hidden w-full max-w-[11rem] sm:block">{primary}</div>}
          </div>

          <div className={preview ? "text-center" : "text-center sm:col-span-3 sm:pr-10 sm:text-left"}>
            <Intro preview={preview} stats={stats} racks={racks} taste={taste} mine={mine} onPeople={onPeople} onView={onView} />
            {profile.bio && (
              <p
                className={`mt-4 max-w-[60ch] text-pretty break-words text-sub leading-relaxed text-content-secondary ${
                  preview ? "mx-auto" : "mx-auto sm:mx-0 sm:mt-5"
                }`}
              >
                {profile.bio}
              </p>
            )}
            {primary && <div className="mt-6 sm:hidden">{primary}</div>}
          </div>
        </div>
        {views && <div className="border-t border-line">{views}</div>}
      </div>
    </div>
  );
}

const many = (n: number, one: string, more: string) => `${n.toLocaleString("es-ES")} ${n === 1 ? one : more}`;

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
        <Skeleton className="mx-auto h-7 w-4/5 sm:mx-0 lg:h-9" />
        <Skeleton className="mx-auto h-7 w-3/5 sm:mx-0 lg:h-9" />
      </div>
    );
  const rackCount = racks ?? stats.lists;
  return (
    <p className={`text-pretty text-title text-content-muted ${preview ? "" : "lg:text-display"}`}>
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

function Fact({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
  if (!onClick) return <span className="whitespace-nowrap text-paper">{children}</span>;
  return (
    <button
      type="button"
      onClick={onClick}
      className="whitespace-nowrap text-paper underline decoration-paper/20 decoration-1 underline-offset-[0.18em] transition-colors hover:decoration-paper"
    >
      {children}
    </button>
  );
}
