"use client";

import Skeleton from "@/components/ui/Skeleton";
import Avatar from "@/components/ui/Avatar";
import RetryImg from "@/components/ui/RetryImg";
import Verified from "@/components/ui/Verified";
import type { Profile, ProfileStats } from "@/lib/data/types";
import type { Highlights } from "@/lib/collection-portrait";
import type { Vinyl } from "@/lib/types";
import { endsSentence, Fact, FACTS, many } from "./Facts";

/** lo que se cuenta de una colección, y a dónde lleva cada cosa */
export type Taste = Highlights & {
  /** los que tenéis los dos */
  shared: Vinyl[];
  onArtist: (name: string) => void;
  onRecord: (v: Vinyl) => void;
};

/**
 * La cabecera de una persona: quién es y su gente, en una línea; debajo, su
 * colección en una frase; y al pie, las secciones de su perfil.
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
  views,
}: {
  profile: Pick<Profile, "displayName" | "username" | "avatarUrl" | "bio" | "verified">;
  backdrop: string | null;
  stats: ProfileStats | null;
  /** dentro del formulario: una columna, y el nombre no es el título de nada */
  preview?: boolean;
  /** los racks que se enseñan, cuando se saben */
  racks?: number;
  /** qué tiene su colección; `undefined` mientras se averigua, `null` si no se sabe */
  taste?: Taste | null;
  /** es tu perfil: la frase te habla a ti */
  mine?: boolean;
  /** ir a una de sus secciones desde la frase */
  onView?: (view: "coleccion" | "racks") => void;
  /** abrir su gente */
  onPeople?: (which: "followers" | "following") => void;
  /** la vuelta atrás, si se ha entrado desde algún sitio */
  back?: React.ReactNode;
  /** lo que se hace con esta persona: seguirla, o editarte */
  primary?: React.ReactNode;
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

      {/* sin caja: se presenta sobre su propio fondo, con el mismo borde
          izquierdo que las cajas de debajo. En «Editar perfil» sí, que ahí es
          la muestra de una página */}
      <div className={`relative ${preview ? "border border-line" : ""}`}>
        <div className={preview ? "px-6 py-6" : "pb-6 pt-2 sm:pb-8 sm:pt-3"}>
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
              {/* en el teléfono la gente baja a su propia línea */}
              <div className="flex flex-wrap gap-x-3 text-sub text-content-muted">
                <span className="max-w-full truncate">@{profile.username}</span>
                {stats && stats.followers + stats.following > 0 && (
                  <span className="flex gap-x-3">
                    {stats.followers > 0 && (
                      <People onClick={onPeople && (() => onPeople("followers"))}>
                        {many(stats.followers, "seguidor", "seguidores")}
                      </People>
                    )}
                    {stats.following > 0 && (
                      <People onClick={onPeople && (() => onPeople("following"))}>
                        {mine ? "Sigues a" : "Sigue a"} {stats.following.toLocaleString("es-ES")}
                      </People>
                    )}
                  </span>
                )}
              </div>
            </div>
            {primary && <div className="hidden shrink-0 sm:block">{primary}</div>}
          </div>

          <div className="mt-5 max-w-[60rem] sm:mt-7">
            <Intro preview={preview} stats={stats} racks={racks} taste={taste} mine={mine} onView={onView} />
            {profile.bio && (
              <p className="mt-3 max-w-[60ch] text-pretty break-words text-sub leading-relaxed text-content-secondary sm:mt-4">
                {profile.bio}
              </p>
            )}
            {primary && <div className="mt-5 sm:hidden">{primary}</div>}
          </div>
        </div>
        {views && <div className="border border-line">{views}</div>}
      </div>
    </div>
  );
}

/** Su gente, al lado del nombre: discreta, pero se toca. */
function People({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
  if (!onClick) return <span className="whitespace-nowrap">{children}</span>;
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative whitespace-nowrap text-content-secondary transition-colors after:absolute after:-inset-x-1.5 after:-inset-y-3 hover:text-paper"
    >
      {children}
    </button>
  );
}

/**
 * Su colección, contada en una frase en vez de repartida en casillas.
 *
 * Lo que es dato va en claro y se toca; lo que lo une, apagado. Cuenta lo que
 * la hace suya —de qué es, a quién vuelve, qué tenéis los dos—, que es
 * lo que no dicen las cifras.
 */
function Intro({
  preview,
  stats,
  racks,
  taste,
  mine,
  onView,
}: {
  preview: boolean;
  stats: ProfileStats | null;
  racks?: number;
  taste?: Taste | null;
  mine: boolean;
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
  const { genres = [], artists = [], shared = [] } = taste ?? {};
  return (
    <p className={`${FACTS} ${preview ? "" : "lg:text-display"}`}>
      <Fact onClick={onView && (() => onView("coleccion"))}>{many(stats.records, "disco", "discos")}</Fact>
      {rackCount > 0 && (
        <>
          {" y "}
          <Fact onClick={onView && (() => onView("racks"))}>{many(rackCount, "rack", "racks")}</Fact>
        </>
      )}
      {genres.length > 0 && (
        <>
          {genres.length > 1 ? ", entre " : ", sobre todo "}
          <Fact>{genres[0].toLowerCase()}</Fact>
          {genres[1] && (
            <>
              {" y "}
              <Fact>{genres[1].toLowerCase()}</Fact>
            </>
          )}
        </>
      )}
      .
      {artists.length > 0 && (
        <>
          {artists.length > 1
            ? `${mine ? " Tus" : " Sus"} artistas de cabecera son `
            : `${mine ? " Tu" : " Su"} artista de cabecera es `}
          {artists.map((a, i) => (
            <span key={a.name}>
              {i > 0 && " y "}
              <Fact wrap onClick={() => taste?.onArtist(a.name)}>
                {a.name}
              </Fact>
            </span>
          ))}
          {`, con ${artists[0].count} discos${artists.length > 1 ? " de cada" : ""}.`}
        </>
      )}
      {shared.length > 0 && (
        <>
          {" Tenéis en común "}
          <Fact wrap onClick={() => taste?.onRecord(shared[0])}>
            {shared[0].title}
          </Fact>
          {shared.length > 1 && ` y ${many(shared.length - 1, "disco", "discos")} más`}
          {(shared.length > 1 || !endsSentence(shared[0].title)) && "."}
        </>
      )}
    </p>
  );
}
