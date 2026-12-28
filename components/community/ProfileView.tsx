"use client";

import { stepsIn } from "@/lib/steps";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Page } from "@/components/app/AppShell";
import Link from "next/link";
import { Cover } from "@/components/ui/Avatar";
import { useDevice } from "@/hooks/useDevice";
import { openSearch } from "@/lib/search-door";
import SplitButton, { SPLIT_TAIL } from "@/components/ui/SplitButton";
import Sheet from "@/components/ui/Sheet";
import EmptyState from "@/components/ui/EmptyState";
import RecordGrid, { RecordTile, SkeletonRecordGrid } from "@/components/record/RecordGrid";
import { useTileSave, useTileSound } from "@/hooks/useRecordTiles";
import FollowButton from "./FollowButton";
import ShareSheet from "@/components/ShareSheet";
import { PROFILE_EVENT, SITE_NAME, SITE_URL } from "@/lib/site";
import SafetyMenu from "@/components/safety/SafetyMenu";
import { useBlocked, useSocial } from "@/hooks/useSocial";
import PersonRow from "./PersonRow";
import RackStrip, { SkeletonRackStrips } from "./RackStrip";
import EditProfileSheet from "./EditProfileSheet";
import { useToast } from "@/components/ui/Toast";
import { useLibrary } from "@/hooks/useLibrary";
import { useRecordActions } from "@/hooks/useRecordActions";
import { usePlaybackContext } from "@/lib/playback-context";
import { useRepository } from "@/hooks/useRepository";
import { isRealId, repositoryKey, resetRepository } from "@/lib/data";
import { useRelationship } from "@/hooks/useRelationship";
import type { ListWithRecord, Profile, ProfileStats, SavedList } from "@/lib/data/types";
import type { Vinyl } from "@/lib/types";
import { highlightsOf, standoutsOf } from "@/lib/collection-portrait";
import { genreLabel } from "@/lib/doors";
import { CoverFrame, InCommon, Standouts } from "./ProfileShowcase";
import ProfileHero, { type Taste } from "./ProfileHero";
import ProfileCharts from "./ProfileCharts";
import PickThreeSheet from "./PickThreeSheet";
import { artistSlug, cleanArtist } from "@/lib/artist";
import RecordSheet from "@/components/mobile/RecordSheet";
import { coverFor } from "@/lib/cover";
import Loading from "@/components/ui/Loading";

import RetryImg from "@/components/ui/RetryImg";
import BackButton from "@/components/ui/BackButton";
import Rail from "@/components/ui/Rail";
/**
 * One profile screen, for you and for everyone else.
 *
 * There used to be two — a server-rendered page for real accounts and a client
 * one for the placeholder community — and they had already drifted: different
 * headers, different empty states, one with a follow button and one without.
 * Two implementations of one screen always drift, and the drift is invisible
 * until someone reports that "the profile looks different from over here".
 *
 * What every consolidated version of this screen does (Instagram, Letterboxd,
 * Are.na all landed in the same place):
 *
 * - **Your profile is the same object as theirs**, with edit affordances swapped
 *   in where the follow button was. Seeing yourself as others see you is the
 *   whole point of having a public profile; a separate "my account" screen
 *   hides the thing you are asking people to publish.
 * - **The counts are the navigation.** Tapping "128 seguidores" is how you get
 *   to the people. Nobody looks for a menu item called "followers".
 * - **Followers and following open as sheets, not pages.** You are inspecting
 *   this profile, not leaving it — and coming back must not cost a page load or
 *   your scroll position.
 */
export default function ProfileView({
  profileId,
  /** rendered before the data arrives, so the name doesn't pop in */
  initialProfile,
}: {
  profileId: string;
  initialProfile?: Profile | null;
}) {
  const repo = useRepository();
  const toast = useToast();
  const router = useRouter();
  const { rel } = useRelationship(profileId);
  const [profile, setProfile] = useState<Profile | null>(initialProfile ?? null);
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [lists, setLists] = useState<ListWithRecord[] | null>(null);
  const [saved, setSaved] = useState<SavedList[]>([]);
  const [covers, setCovers] = useState<Record<string, string[]>>({});
  const [people, setPeople] = useState<"followers" | "following" | null>(null);
  const [editing, setEditing] = useState(false);
  const [sharing, setSharing] = useState(false);

  const isYou = rel?.isYou ?? false;
  const sound = useTileSound();
  const audio = usePlaybackContext();
  const lib = useLibrary();
  const corner = useTileSave(lib);

  // guardado desde Ajustes, con tu perfil debajo
  useEffect(() => {
    const onSaved = (e: Event) => {
      const next = (e as CustomEvent<Profile>).detail;
      setProfile((p) => (p?.id === next.id ? { ...p, ...next } : p));
    };
    window.addEventListener(PROFILE_EVENT, onSaved);
    return () => window.removeEventListener(PROFILE_EVENT, onSaved);
  }, []);

  /** si la tienes bloqueada: nadie más lo sabe, y se deshace desde aquí */
  const social = useSocial();
  const [blocked, setBlocked] = useBlocked(profileId);
  const onBlocked = (now: boolean) => {
    setBlocked(now);
    load();
  };
  const unblock = async () => {
    try {
      await social.repo.unblockProfile(profileId);
      onBlocked(false);
      resetRepository();
      toast.show(`Has desbloqueado a ${profile?.displayName ?? "esta persona"}`);
    } catch {
      toast.show("No se ha podido desbloquear. Inténtalo otra vez.", { tone: "error" });
    }
  };

  const read = useCallback(() => {
    return Promise.all([
      repo.getProfile(profileId),
      repo.profileStats(profileId),
      repo.listsOfProfile(profileId),
    ]).then(([p, s, l]) => {
      // never overwrite a profile the server already resolved with a null: a
      // failed lookup should leave the page as it was, not blank the name
      if (p) setProfile(p);
      setStats(s);
      setLists(l);
      // The mosaics used to be built by cross-referencing each list's ids
      // against your own library — which only exists for your own profile, and
      // only on the local backend. Everyone else got fourteen empty squares.
      if (l.length) {
        repo
          .coversOfLists(l.map((x) => x.id))
          .then(setCovers)
          .catch(() => {});
      }
    });
  }, [repo, profileId]);
  // si falla, se queda lo que había
  const load = useCallback(() => void read().catch(() => {}), [read]);

  useEffect(load, [load]);

  // Only yours: someone else's saved lists and full library are a different
  // question, and answering it here would mean four requests on every visit.
  useEffect(() => {
    if (!isYou) return;
    repo
      .savedLists()
      .then((all) => {
        setSaved(all);
        if (all.length) {
          repo
            .coversOfLists(all.map((x) => x.id))
            .then((c) => setCovers((prev) => ({ ...prev, ...c })))
            .catch(() => {});
        }
      })
      .catch(() => {});
  }, [repo, isYou]);

  const coversOf = useCallback((l: ListWithRecord) => covers[l.id] ?? [], [covers]);

  /**
   * Los discos de esta persona, que es de lo que va todo lo demás.
   *
   * Para ti salen de la biblioteca, que ya está cargada. Para quien visitas
   * hay que leerlos de sus racks públicos — hasta ocho, que es de sobra para
   * hacer un retrato y acotado para no barrer la comunidad entera por una
   * visita. De paso se cuenta en cuántos racks aparece cada disco, que es de
   * donde salen los destacados: lo que alguien ha colocado tres veces le
   * importa tres veces.
   */
  const [loose, setTheirs] = useState<Vinyl[] | null>(null);
  // los tuyos salen de la biblioteca, que se entera en el acto de lo que cambias
  const theirs = isYou ? (lib.ready ? lib.own : null) : loose;
  const [timesFiled, setTimesFiled] = useState<Map<string, number>>(new Map());

  /** los que solo están en deseos: no los tiene, así que no cuentan en sus cifras */
  const [wished, setWished] = useState<Set<string>>(new Set());
  useEffect(() => {
    let alive = true;
    void (async () => {
      // en el tuyo, lo que tienes y lo que quieres lo separa la biblioteca
      const all = isYou ? [] : (lists ?? []);
      const wish = all.find((l) => l.kind === "wishlist");
      const home = all.find((l) => l.kind === "collection");
      if (!wish) return new Set<string>();
      const [w, h] = await Promise.all([repo.releasesOfList(wish.id), home ? repo.releasesOfList(home.id) : []]);
      const has = new Set(h.map((v) => v.id));
      return new Set(w.map((v) => v.id).filter((id) => !has.has(id)));
    })()
      .catch(() => new Set<string>())
      .then((ids) => alive && setWished(ids));
    return () => {
      alive = false;
    };
  }, [repo, isYou, lists]);

  /** los racks que se enseñan: la colección tiene su propia sección */
  const racks = lists?.filter((l) => l.kind !== "collection") ?? null;

  const listKey = (lists ?? []).slice(0, 8).map((l) => l.id).join(",");
  useEffect(() => {
    if (!listKey) {
      if (lists !== null) setTheirs([]);
      return;
    }
    let alive = true;
    Promise.all(
      listKey.split(",").map((id) => repo.releasesOfList(id).catch(() => [] as Vinyl[])),
    ).then((buckets) => {
      if (!alive) return;
      const filed = new Map<string, number>();
      const byId = new Map<string, Vinyl>();
      for (const bucket of buckets)
        for (const v of bucket) {
          byId.set(v.id, v);
          filed.set(v.id, (filed.get(v.id) ?? 0) + 1);
        }
      setTimesFiled(filed);
      setTheirs([...byId.values()]);
    });
    return () => {
      alive = false;
    };
  }, [listKey, repo, lists]);

  /**
   * Los tres elegidos, con red de seguridad.
   *
   * Si alguien no ha elegido ninguno todavía, se enseñan los que más ha
   * colocado — un perfil sin nada arriba es un perfil que no presenta a nadie,
   * y la adivinanza es razonable mientras no haya decisión. En el tuyo no: ahí
   * el hueco es una invitación a elegir, porque es lo único de esta pantalla
   * que merece pedirse.
   */
  const [picks, setPicks] = useState<string[]>([]);
  useEffect(() => {
    repo
      .picksOf(profileId)
      .then(setPicks)
      .catch(() => setPicks([]));
  }, [repo, profileId]);

  /* Un favorito puede ser un disco que no se tiene: no está en ningún rack, así
     que se pide aparte. */
  const [apart, setApart] = useState<Vinyl[]>([]);
  useEffect(() => {
    if (!theirs) return;
    const missing = picks.filter((id) => !theirs.some((v) => v.id === id));
    let alive = true;
    void Promise.all(missing.map((id) => repo.recordBySlug(id).catch(() => null))).then(
      (all) => alive && setApart(all.filter((v): v is Vinyl => Boolean(v))),
    );
    return () => {
      alive = false;
    };
  }, [repo, picks, theirs]);

  const standouts = useMemo(
    () => standoutsOf(theirs ?? [], timesFiled),
    [theirs, timesFiled],
  );
  const picked = useMemo(() => {
    const chosen = picks
      .map((id) => [...(theirs ?? []), ...apart].find((v) => v.id === id))
      .filter((v): v is Vinyl => Boolean(v));
    if (chosen.length > 0) return chosen;
    return isYou ? [] : standouts;
  }, [picks, theirs, apart, standouts, isYou]);

  /** lo que tenéis los dos, que es la razón de que esta pantalla exista */
  const mineIds = useMemo(() => {
    if (isYou || !lib.ready) return null;
    // Sin cuenta no hay «tú» que comparar con alguien de verdad: la estantería
    // de prueba no es de nadie, y cruzarla con un perfil real inventa afinidad.
    if (isRealId(profileId) && repositoryKey() !== "supabase") return null;
    return new Set(lib.owned.map((v) => v.id));
  }, [isYou, lib.ready, lib.owned, profileId]);

  const shared = useMemo(
    () => (mineIds ? (theirs ?? []).filter((v) => mineIds.has(v.id)) : []),
    [theirs, mineIds],
  );

  const owned = useMemo(
    () => (isYou ? lib.owned : (theirs ?? []).filter((v) => !wished.has(v.id))),
    [isYou, lib.owned, theirs, wished],
  );

  /** lo último que ha entrado, que es lo que hace que alguien vuelva */
  const latest = useMemo(() => owned.slice(-12).reverse(), [owned]);

  const [openRecord, setOpenRecord] = useState<Vinyl | null>(null);
  const record = useRecordActions(lib, openRecord);
  /** la tira o la cuadrícula desde la que se abrió: es la que se recorre */
  const [among, setAmong] = useState<Vinyl[]>([]);
  const openFrom = (list: Vinyl[]) => (v: Vinyl) => {
    setAmong(list);
    setOpenRecord(v);
  };
  const [tab, setTab] = useState<View>("perfil");

  /** con quién se compara; de una estantería de prueba, con nadie (arriba) */
  const comparing = !isYou && !(isRealId(profileId) && repositoryKey() !== "supabase");
  /** lo que cuenta la frase de arriba; `undefined` hasta saberlo todo */
  const taste = useMemo((): Taste | undefined => {
    if (theirs === null || !stats || (comparing && mineIds === null)) return undefined;
    const found = highlightsOf(
      owned.map((v) => ({ ...v, artist: cleanArtist(v.artist), genre: genreLabel(v.genre) ?? "" })),
    );
    // de una colección a medias no se puede decir cuál es el más nada
    const whole = owned.length >= stats.records;
    return {
      genres: found.genres,
      artists: whole ? found.artists : [],
      shared,
      onArtist: (name) => router.push(`/artista/${artistSlug(name)}`),
      onRecord: (v) => {
        setAmong([]);
        setOpenRecord(v);
      },
    };
  }, [theirs, stats, comparing, mineIds, owned, shared, router]);
  const [picking, setPicking] = useState(false);


  /**
   * El fondo lo pone su propia estantería.
   *
   * La portada del disco que más ha colocado, difuminada: cada pantalla de la
   * aplicación se pinta con aquello de lo que habla, y una colección son sus
   * discos. Si no hay ninguno todavía, no se inventa nada — queda el relleno
   * de la aplicación, que es honesto: esa estantería está vacía.
   */
  const backdrop = standouts[0] ? coverFor(standouts[0]) : null;

  const shareIt = (
    <button
      type="button"
      onClick={() => setSharing(true)}
      aria-label={isYou ? "Compartir tu perfil" : `Compartir el perfil de ${profile?.displayName ?? ""}`}
      className={SPLIT_TAIL}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
        <path
          d="M8 10.5V2.6 M5 5.4 L8 2.4 L11 5.4"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M3.2 9.4v3.2a1 1 0 0 0 1 1h7.6a1 1 0 0 0 1-1V9.4"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    </button>
  );
  const more = (
    <>
      {shareIt}
      {rel && profile && (
        <SafetyMenu target="profile" id={profileId} person={profile} blocked={blocked} onBlocked={onBlocked} look="tail" />
      )}
    </>
  );

  return (
    <Page
      width="full"
      bar={{ title: profile?.displayName ?? "", back: isYou ? undefined : {} }}
      onRefresh={read}
    >
      {/* Una caja en celdas: quién es, cuánta gente y, al pie, las formas de
          mirar lo que tiene. El fondo es su propia portada: cada
          pantalla se pinta con aquello de lo que habla. */}
      <header className="mb-4 sm:mb-6">
        <ProfileHero
          profile={{
            displayName: profile?.displayName ?? "",
            username: profile?.username ?? "",
            avatarUrl: profile?.avatarUrl ?? null,
            verified: profile?.verified,
          }}
          backdrop={backdrop}
          stats={stats}
          racks={racks?.length}
          taste={taste}
          mine={isYou}
          onPeople={setPeople}
          onView={setTab}
          // en el tuyo no: es una pestaña, no un destino al que se llega
          back={!isYou && <BackButton />}
          primary={
            isYou ? (
              <SplitButton variant="secondary" onClick={() => setEditing(true)} tail={<>{shareIt}<SettingsLink /></>}>
                Editar perfil
              </SplitButton>
            ) : blocked ? (
              <SplitButton variant="secondary" onClick={() => void unblock()} tail={more}>
                Desbloquear
              </SplitButton>
            ) : (
              <FollowButton profileId={profileId} displayName={profile?.displayName ?? ""} block tail={more} />
            )
          }
          views={
            /* Tres preguntas distintas: quién es, qué tiene y cómo lo ordena.
               Las mismas tres en tu perfil y en el de otra persona. */
            <Views
              value={tab}
              onChange={setTab}
              views={[
                { value: "perfil", label: "Perfil" },
                { value: "coleccion", label: "Colección" },
                { value: "racks", label: "Racks" },
              ]}
            />
          }
        />
        {blocked && <p className="relative mt-4 text-sub text-content-muted">La tienes bloqueada.</p>}
      </header>

      {tab === "perfil" && (
        <>
          {!isYou && shared.length > 0 && <InCommon records={shared} onOpen={openFrom(shared)} />}

          <Standouts
            records={picked}
            onOpen={openFrom(picked)}
            mine={isYou}
            chosen={picked !== standouts}
            onEdit={isYou ? () => setPicking(true) : undefined}
          />

          <CoverFrame
            title="Últimos discos añadidos"
            note={isYou ? "Los más recientes de tu colección" : "Los más recientes de su colección"}
            records={latest}
            onOpen={openFrom(latest)}
          />

          <ProfileCharts records={owned} />
        </>
      )}

      {tab === "coleccion" && (
        <section className="pb-12">
          {theirs === null ? (
            <SkeletonRecordGrid />
          ) : owned.length === 0 ? (
            <EmptyState
              title={isYou ? "Tu colección está vacía" : "Todavía no ha enseñado ningún disco"}
              body={
                isYou
                  ? "Busca un disco por título, artista o código de barras y quedará guardado aquí."
                  : "Cuando publique un rack, sus discos aparecerán en esta pestaña."
              }
              action={
                isYou
                  ? { label: "Buscar discos", onClick: () => openSearch() }
                  : { label: "Explorar colecciones", href: "/explorar" }
              }
            />
          ) : (
            <RecordGrid>
              {owned.map((v, i) => (
                <RecordTile
                  key={v.id}
                  vinyl={v}
                  title={v.title}
                  subtitle={cleanArtist(v.artist)}
                  eager={i < 5}
                  onOpen={() => openFrom(owned)(v)}
                  {...sound.of(v)}
                  corner={isYou ? null : corner(v)}
                />
              ))}
            </RecordGrid>
          )}
        </section>
      )}

      {tab === "racks" && (
        <section className="pb-12">
          <RackList
            lists={racks}
            mine={isYou}
            canLike={!blocked}
            coversOf={coversOf}
            empty={
              isYou ? (
                <EmptyState
                  title="Todavía no has publicado ningún rack"
                  body="Un rack es la forma de contar por qué estos discos están juntos. «El turno de noche» dice más que «Rock, 40 discos»."
                  action={{ label: "Ir a mi colección", href: "/coleccion" }}
                />
              ) : (
                <EmptyState
                  title={`${profile?.displayName ?? "Esta persona"} no tiene racks públicos`}
                  body={
                    blocked
                      ? "Cuando publique alguno aparecerá aquí."
                      : "Cuando publique alguno aparecerá aquí. Mientras tanto, puedes seguirle para enterarte."
                  }
                  action={{ label: "Explorar otras colecciones", href: "/explorar" }}
                />
              )
            }
          />

          {/* Los racks de otra gente que has guardado son tuyos de otra manera
              — los usas, no los has hecho — así que van al final y con su
              nombre puesto. */}
          {isYou && saved.length > 0 && (
            <div className="mt-12">
              <h2 className="mb-4 text-sub text-content-secondary">Guardados de otra gente</h2>
              <RackList lists={saved} mine={false} showOwner coversOf={coversOf} empty={null} />
            </div>
          )}
        </section>
      )}

      {isYou && (
        <PickThreeSheet
          open={picking}
          onClose={() => setPicking(false)}
          records={[...apart, ...(theirs ?? [])]}
          current={picks}
          onSave={async (ids) => {
            try {
              await repo.setPicks(ids);
            } catch {
              // la hoja sigue abierta con lo elegido: basta con volver a darle
              toast.show("No se han guardado tus discos favoritos. Inténtalo otra vez.", { tone: "error" });
              return false;
            }
            setPicks(ids);
            // sustituye al aviso de un intento anterior que falló
            toast.show("Discos favoritos guardados");
            return true;
          }}
        />
      )}

      <RecordSheet
        {...record}
        steps={stepsIn(among, openRecord?.id, setOpenRecord)}
        onClose={() => setOpenRecord(null)}
        playing={audio.playing && audio.nowPlaying?.id === openRecord?.id}
        onTogglePlay={(v) => audio.toggle(v)}
      />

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

      <PeopleSheet
        which={people}
        profileId={profileId}
        displayName={profile?.displayName ?? ""}
        onClose={() => setPeople(null)}
      />

      {isYou && profile && (
        <EditProfileSheet
          open={editing}
          onClose={() => setEditing(false)}
          profile={profile}
          onSaved={(p) => {
            setProfile(p);
            load();
          }}
        />
      )}
    </Page>
  );
}

/**
 * En el teléfono esta es la única puerta a los ajustes. Con la barra de arriba
 * no hace falta: Ajustes está en el menú de tu cuenta.
 */
function SettingsLink() {
  const { isPhone } = useDevice();
  if (!isPhone) return null;
  return (
    <Link href="/ajustes" aria-label="Ajustes" className={SPLIT_TAIL}>
      {/* un engranaje con dientes: el círculo con rayas se leía como un sol */}
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden>
        <circle cx="12" cy="12" r="3.2" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    </Link>
  );
}

type View = "perfil" | "coleccion" | "racks";

/** Las secciones del perfil: tres celdas al pie de su caja. */
function Views({
  views,
  value,
  onChange,
}: {
  views: { value: View; label: string }[];
  value: View;
  onChange: (v: View) => void;
}) {
  return (
    <div role="tablist" className="grid grid-cols-3 divide-x divide-line">
      {views.map((v) => {
        const on = v.value === value;
        return (
          <button
            key={v.value}
            role="tab"
            aria-selected={on}
            onClick={() => onChange(v.value)}
            className={`flex h-12 min-w-0 items-center justify-center gap-1.5 px-1 text-sub transition-colors sm:h-14 sm:gap-2 sm:text-body ${
              on ? "bg-fill text-paper" : "text-content-muted hover:bg-fill-subtle hover:text-paper"
            }`}
          >
            <span className="truncate">{v.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function RackList({
  lists,
  mine,
  showOwner,
  coversOf,
  empty,
  canLike = true,
}: {
  lists: ListWithRecord[] | null;
  mine: boolean;
  showOwner?: boolean;
  canLike?: boolean;
  coversOf: (l: ListWithRecord) => string[];
  empty: React.ReactNode;
}) {
  if (lists === null) return <SkeletonRackStrips />;
  if (lists.length === 0) return <>{empty}</>;
  return (
    <ul className="appear space-y-4 sm:space-y-6">
      {lists.map((l) => (
        <li key={l.id}>
          <RackStrip list={l} mine={mine} showOwner={showOwner} covers={coversOf(l)} canLike={canLike} />
        </li>
      ))}
    </ul>
  );
}

/**
 * Followers and following, in a sheet.
 *
 * Loaded when it opens rather than with the page: two lists of people nobody
 * asked for is a lot of requests for a screen whose job is the collection.
 */
function PeopleSheet({
  which,
  profileId,
  displayName,
  onClose,
}: {
  which: "followers" | "following" | null;
  profileId: string;
  displayName: string;
  onClose: () => void;
}) {
  const repo = useRepository();
  const [rows, setRows] = useState<Profile[] | null>(null);

  useEffect(() => {
    if (!which) return;
    setRows(null);
    const p = which === "followers" ? repo.followersOf(profileId) : repo.followingOf(profileId);
    p.then(setRows).catch(() => setRows([]));
  }, [which, repo, profileId]);

  return (
    <Sheet
      open={Boolean(which)}
      onClose={onClose}
      title={which === "followers" ? "Seguidores" : "Siguiendo"}
      subtitle={displayName}
      size="tall"
      width={420}
    >
      <div className="px-5 py-1">
        {rows === null && (
          <div className="flex justify-center py-8">
            <Loading size={40} />
          </div>
        )}
        {rows?.length === 0 && (
          <p className="py-6 text-sub text-content-muted">
            {which === "followers"
              ? "Todavía no le sigue nadie."
              : "Todavía no sigue a nadie."}
          </p>
        )}
        <ul>
          {(rows ?? []).map((p) => (
            <li key={p.id}>
              <PersonRow profile={p} />
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}
