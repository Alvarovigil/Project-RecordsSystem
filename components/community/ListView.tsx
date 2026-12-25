"use client";

import BackButton from "@/components/ui/BackButton";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Page } from "@/components/app/AppShell";
import Avatar, { Cover } from "@/components/ui/Avatar";
import { IconButton } from "@/components/record/RecordHero";
import { useRouter } from "next/navigation";
import EmptyState from "@/components/ui/EmptyState";
import { SkeletonCovers } from "@/components/ui/Skeleton";
import SaveListButton from "./SaveListButton";
import FollowButton from "./FollowButton";
import ListMetrics from "./ListMetrics";
import CollaboratorsSheet, { CollaboratorFaces } from "./CollaboratorsSheet";
import RecordSheet from "@/components/mobile/RecordSheet";
import Crate from "@/components/ui/Crate";
import { coverFor } from "@/lib/cover";
import { useLibrary } from "@/hooks/useLibrary";
import { usePlaybackContext } from "@/lib/playback-context";
import ShareSheet from "@/components/ShareSheet";
import SafetyMenu from "@/components/safety/SafetyMenu";
import { SITE_URL } from "@/lib/site";
import { useRepository } from "@/hooks/useRepository";
import { useBlocked } from "@/hooks/useSocial";
import { useRelationship } from "@/hooks/useRelationship";
import { useBackTo } from "@/hooks/useBackTo";
import type { ListWithRecord } from "@/lib/data/types";
import type { Vinyl } from "@/lib/types";
import { listTitleFor } from "@/lib/list-title";
import { shareOfRack } from "@/lib/share-rack";

import RetryImg from "@/components/ui/RetryImg";
/**
 * A list, whoever made it.
 *
 * One screen for your own list, someone else's, and one you share — because
 * the alternative (which this replaced) was two components that had already
 * grown different headers, different empty states, and a follow button on one
 * of them only.
 *
 * What changes by ownership is which controls appear, never the shape:
 *
 * | you own it        | Compartir · Invitar · (editar en la estantería) |
 * | someone else's    | Guardar · ⋯ (duplicar, compartir, ver perfil)   |
 * | you collaborate   | as above, plus the faces and "salir de la lista" |
 *
 * The back link names a place rather than saying "Atrás", and the place is
 * where you actually came from: Explorar, Actividad, a profile. Naming the
 * owner every time was right for one of the four ways in and sent everybody
 * else somewhere they had never been.
 */
export default function ListView({
  listId,
  ownerId,
  slug,
  /** rendered before the fetch lands so the title doesn't pop in */
  initial,
}: {
  listId?: string;
  ownerId: string;
  slug: string;
  initial?: Partial<ListWithRecord>;
}) {
  const repo = useRepository();
  const [list, setList] = useState<ListWithRecord | null>(null);
  const [items, setItems] = useState<Vinyl[] | null>(null);
  /** no se ha podido leer, que no es lo mismo que estar vacío */
  const [failed, setFailed] = useState(false);
  const [attribution, setAttribution] = useState<Record<string, string>>({});
  const [sharing, setSharing] = useState(false);
  /** colaboras en él: puedes añadir discos, y salirte */
  const [helping, setHelping] = useState(false);
  /** the 9:16 card, which is a different thing from inviting a collaborator */
  const [shareCard, setShareCard] = useState(false);
  /** the record whose sheet is open, wherever you found it */
  const [open, setOpen] = useState<Vinyl | null>(null);
  const lib = useLibrary();
  const audio = usePlaybackContext();
  const { nowPlaying, playing } = audio;
  const { rel } = useRelationship(ownerId);
  const [blocked, setBlocked] = useBlocked(ownerId);
  // where you came from, when it was one of ours; the owner's profile when it
  // was not — the one destination that is always true for this page
  const cameFrom = useBackTo();
  const router = useRouter();
  /* el color de la pantalla lo pone el último disco que entró en el cajón */
  const ground = items && items.length > 0 ? coverFor(items[items.length - 1]) : null;
  const isOwner = rel?.isYou ?? false;

  const handle = initial?.owner?.username;
  const load = useCallback(async () => {
    const lists = await repo.listsOfProfile(ownerId);
    const listed = lists.find((l) => (listId ? l.id === listId : l.slug === slug));
    // un rack «solo con el enlace», o uno privado que compartes, no sale en el
    // perfil: se pide por su dirección, que es lo que ha traído aquí
    const linked = !listed && handle ? await repo.rackByLink(handle, slug) : null;
    const found = listed ?? linked?.list ?? null;
    setList(found);
    if (!found) return setItems([]);
    const releases = linked?.releases ?? (await repo.releasesOfList(found.id));
    setItems(releases);

    // Who put each record here — only worth asking on a shared list, where the
    // answer is the difference between "our list" and "a pile".
    const people = await repo.collaboratorsOf(found.id);
    const editors = people.filter((p) => !p.pending && p.role === "editor");
    const me = editors.length ? await repo.getCurrentProfile() : null;
    setHelping(Boolean(me && editors.some((p) => p.profile.id === me.id)));
    if (people.filter((p) => !p.pending).length > 1) {
      const pairs = await Promise.all(
        releases.map(async (r) => [r.id, (await repo.addedBy(found.id, r.id))?.displayName ?? ""] as const),
      );
      setAttribution(Object.fromEntries(pairs.filter(([, name]) => name)));
    }
  }, [repo, ownerId, listId, slug, handle]);

  useEffect(() => {
    load().catch(() => setFailed(true));
  }, [load]);

  const retry = () => {
    setFailed(false);
    load().catch(() => setFailed(true));
  };

  // "Mi Colección" on someone else's page names a person who is not you
  const title = list
    ? listTitleFor(list, isOwner)
    : initial?.title
      ? listTitleFor(initial as Parameters<typeof listTitleFor>[0], isOwner)
      : "…";
  const owner = list?.owner ?? initial?.owner;

  /**
   * Sharing opens the card rather than the system dialog.
   *
   * It used to hand the URL straight to `navigator.share`, which on a phone
   * means the receiving app gets a line of text — and a rack is a wall of
   * covers, which is the only part of it worth looking at. The sheet makes the
   * picture first and still offers the link underneath for anybody who wanted
   * the link.
   */
  const share = () => setShareCard(true);

  return (
    <Page width="content">

      {/**
       * The crate, centred, with the room lit by what is in it.
       *
       * This was a left-aligned row: a small crate beside a column of title,
       * paragraph, chips and buttons — the same header shape as a settings
       * page. A rack is not a document with an illustration; it is an object
       * somebody assembled, and the page should open on the object.
       *
       * So the crate is the subject, on the centre line, at a size you can
       * actually see the sleeves in, and everything else is caption under it.
       * Behind it the covers bleed upward as a wash of their own colour — the
       * same idea as the light the desktop shelf throws when you open a
       * record, and the reason a rack of Blue Note reissues and a rack of
       * hardcore no longer arrive on identical black.
       *
       * The measure stays narrow even though the block is centred: centred
       * text is harder to read line-to-line, so it is only allowed where it is
       * short.
       */}
      <header
        className="bleed-screen relative mb-8 pb-2 text-center"
        style={{ marginTop: "calc(-1 * max(1.5rem, var(--safe-top)))" }}
      >
        {/* La vuelta, como en un perfil y en un artista: el mismo círculo en
            la misma esquina. Era un «← Rackr Club» de 13px que en el móvil
            era un blanco de 20px de alto. El rack sabe de dónde vienes, y
            eso se queda en la etiqueta. */}
        {owner && (
          <BackButton
            href={cameFrom?.href ?? `/u/${owner.username}`}
            label={`Volver a ${
              cameFrom && cameFrom.href !== `/u/${owner.username}` ? cameFrom.label : owner.displayName
            }`}
            className="absolute left-gutter z-10"
            style={{ top: "calc(max(1.5rem, var(--safe-top)) + 0.25rem)" }}
          />
        )}
        {/**
         * El mismo fondo que un disco y que un artista: aquello de lo que
         * habla la pantalla, difuminado y llevado a negro.
         *
         * Antes era un resplandor de tres portadas a 45% de opacidad sobre el
         * gris de la aplicación — bonito y de otra familia. Un rack es un
         * cajón de discos, así que el fondo es el disco que hay dentro, con el
         * mismo degradado de seis paradas que las otras dos pantallas. Que las
         * tres se pinten igual es lo que hace que se lean como la misma
         * aplicación y no como tres páginas.
         */}
        <div className="ground-edge relative h-[46svh] max-h-[420px] w-full overflow-hidden">
          {ground ? (
            <RetryImg src={ground} alt="" className="h-full w-full scale-125 object-cover blur-2xl" />
          ) : (
            <div className="h-full w-full bg-fill-subtle" />
          )}
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(to bottom," +
                "rgba(10,10,10,0.42) 0%," +
                "rgba(10,10,10,0.14) 26%," +
                "rgba(10,10,10,0.22) 46%," +
                "rgba(10,10,10,0.52) 64%," +
                "rgba(10,10,10,0.82) 80%," +
                "rgba(10,10,10,0.95) 91%," +
                "#0a0a0a 100%)",
            }}
          />

          {/* El cajón, encima de su propio color y al tamaño en el que se ven
              las fundas: un rack es un objeto que alguien ha montado, y la
              pantalla abre en el objeto. */}
          {items && items.length > 0 && (
            <span className="absolute inset-x-0 mx-auto block w-[62%] max-w-[260px] sm:max-w-[min(260px,26svh)]" style={{ top: "calc(max(1.5rem, var(--safe-top)) + 1rem)" }}>
              <Crate covers={items.slice(-3).reverse().map((v) => coverFor(v))} />
            </span>
          )}
        </div>

        <div className="relative -mt-24 mx-auto w-full max-w-[520px] px-5">
          <h1 className="mx-auto max-w-[18ch] text-title font-medium leading-tight text-paper">
            {title}
          </h1>

          {(list?.description || initial?.description) && (
            <p className="mx-auto mt-3 max-w-[42ch] text-sub leading-relaxed text-content-secondary">
              {list?.description ?? initial?.description}
            </p>
          )}

          {/* De quién es y cuánto hay: una línea, y las dos cifras detrás. */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3.5 gap-y-2.5">
            {owner && (
              <Link
                href={`/u/${owner.username}`}
                className="pressable hit flex items-center gap-2 text-sub text-content-secondary transition-colors hover:text-paper"
              >
                <Avatar
                  name={owner.displayName}
                  handle={owner.username}
                  src={owner.avatarUrl}
                  size="sm"
                />
                {owner.displayName}
              </Link>
            )}
            <span aria-hidden className="text-content-faint">·</span>
            <span className="text-sub text-content-muted">
              {items?.length ?? list?.itemCount ?? 0}{" "}
              {(items?.length ?? list?.itemCount) === 1 ? "disco" : "discos"}
            </span>
            {list && (
              <ListMetrics listId={list.id} saves={list.saves} likes={list.likes} size="md" canLike={!blocked} />
            )}
            {list && <CollaboratorFaces listId={list.id} onOpen={() => setSharing(true)} />}
          </div>

          {/**
           * La misma botonera que un disco: una acción con nombre y los
           * redondos al lado. Lo que cambia por quién eres es lo que dice el
           * botón, nunca la forma — y nunca hay un botón desactivado
           * explicando lo que podrías hacer si fueras otro.
           */}
          <div className="mt-6 flex items-center justify-center gap-3">
            {isOwner ? (
              <button
                onClick={() => setSharing(true)}
                className="pressable flex h-12 min-w-0 flex-1 max-w-[280px] items-center justify-center rounded-full bg-paper px-5 text-sub font-medium text-ink"
              >
                Invitar a editar
              </button>
            ) : helping ? (
              <button
                onClick={() => setSharing(true)}
                className="pressable flex h-12 min-w-0 max-w-[280px] flex-1 items-center justify-center rounded-full bg-fill px-5 text-sub font-medium text-paper hover:bg-fill-strong"
              >
                Colaboras en este rack
              </button>
            ) : blocked ? null : list?.kind === "collection" && owner ? (
              /* La colección de alguien no es una lista que se guarda: es todo
                 lo que tiene y cambia cada vez que compra un disco. Lo que se
                 quería al pulsar era seguirle. */
              <FollowButton profileId={owner.id} displayName={owner.displayName} />
            ) : (
              list &&
              owner && (
                <SaveListButton
                  listId={list.id}
                  ownerName={owner.displayName}
                />
              )
            )}

            <IconButton label="Compartir" onClick={share}>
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
            </IconButton>

            {!isOwner && owner && list && (
              <SafetyMenu target="list" id={list.id} person={owner} blocked={blocked} onBlocked={setBlocked} look="button" />
            )}

            {isOwner && (
              <IconButton label="Editar en mi colección" onClick={() => router.push("/coleccion")}>
                <path
                  d="M3 10.6 10.2 3.4a1.4 1.4 0 0 1 2 2L5 12.6 2.4 13.4Z"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
              </IconButton>
            )}
          </div>
          {/* por qué faltan «Guardar» y el corazón; se deshace en el «…» */}
          {blocked && !isOwner && (
            <p className="mt-4 text-sub text-content-muted">Tienes bloqueada a esta persona.</p>
          )}
        </div>
      </header>

      <div className="mt-8">
        {items === null && failed ? (
          <EmptyState
            title="No hemos podido abrir este rack"
            body="Puede ser la conexión. Lo que hay dentro sigue en su sitio."
            action={{ label: "Reintentar", onClick: retry }}
          />
        ) : items === null ? (
          <SkeletonCovers n={10} cols="grid-cols-3 sm:grid-cols-5" />
        ) : items.length === 0 ? (
          <EmptyState
            title={isOwner ? "Este rack todavía está vacío" : "Aquí no hay discos todavía"}
            body={
              isOwner
                ? "Abre tu colección y arrastra discos a este rack, o guárdalos desde el buscador."
                : blocked
                  ? "Quien lo hizo no ha añadido nada por ahora."
                  : "Quien lo hizo no ha añadido nada por ahora. Guárdalo y te enterarás cuando lo haga."
            }
            action={
              isOwner
                ? { label: "Ir a mi colección", href: "/coleccion" }
                : { label: "Explorar otros racks", href: "/explorar" }
            }
          />
        ) : (
          <ul className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-4 lg:grid-cols-5">
            {items.map((v) => {
              const sounding = nowPlaying?.id === v.id;
              return (
                <li key={v.id} className="group relative">
                  {/**
                   * The same tile as the collection's grid, because it is the
                   * same object. A record on somebody else's list was a
                   * picture with a caption — you could not play it, open it or
                   * take it. But what you want when you see a record you like
                   * on a stranger's shelf is exactly what you want on your
                   * own, and the answer should not depend on whose page you
                   * happen to be standing on.
                   */}
                  <button
                    onClick={() => setOpen(v)}
                    className="block w-full text-left"
                    aria-label={`${v.artist} — ${v.title}`}
                  >
                    <span
                      className={`relative block aspect-square w-full overflow-hidden bg-fill-subtle outline-offset-2 transition ${
                        sounding ? "outline outline-1 outline-paper/70" : ""
                      }`}
                    >
                      <Cover vinyl={v} alt={v.title} />
                    </span>
                  </button>

                  {v.previewUrl && (
                    <button
                      onClick={() => (sounding ? audio.toggleCurrent() : audio.play(v))}
                      aria-label={sounding && playing ? `Pausar ${v.title}` : `Escuchar ${v.title}`}
                      className={`pressable hit absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full border border-line-strong bg-ink/70 text-paper backdrop-blur-sm transition focus:opacity-100 ${
                        sounding ? "opacity-100" : "reveal-on-hover"
                      }`}
                    >
                      {sounding && playing ? (
                        <svg width="10" height="10" viewBox="0 0 14 14" fill="none">
                          <rect x="3" y="2" width="3" height="10" fill="currentColor" />
                          <rect x="8" y="2" width="3" height="10" fill="currentColor" />
                        </svg>
                      ) : (
                        <svg width="10" height="10" viewBox="0 0 14 14" fill="none">
                          <path d="M3 2 L12 7 L3 12 Z" fill="currentColor" />
                        </svg>
                      )}
                    </button>
                  )}

                  <button onClick={() => setOpen(v)} className="block w-full text-left" tabIndex={-1}>
                    <span className="mt-2 block truncate text-sub text-paper">{v.title}</span>
                    <span className="block truncate text-caption text-content-muted">{v.artist}</span>
                  </button>

                  {/* attribution only where it means something: on a shared list */}
                  {attribution[v.id] && (
                    <p className="mt-1 truncate text-caption text-content-faint">
                      lo puso {attribution[v.id]}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Playing, and saving into a list of your own, work here exactly as
          they do on your own shelf. Taking a record OUT is the one thing that
          does not: those two rows act on your collection, and this is not it. */}
      <RecordSheet
        vinyl={open}
        onClose={() => setOpen(null)}
        canEdit={false}
        collections={lib.lists.map((l) => ({
          id: l.id,
          name: l.title,
          vinylIds: lib.idsOf(l.id),
          kind: l.kind,
        }))}
        activeListId=""
        playing={playing && nowPlaying?.id === open?.id}
        onTogglePlay={(v) => (nowPlaying?.id === v.id ? audio.toggleCurrent() : audio.play(v))}
        onAddTo={(listId, v) => lib.saveToList(v, listId)}
        onRemoveFromActive={() => {}}
        onDelete={() => {}}
      />

      {owner && list && (
        <ShareSheet
          open={shareCard}
          onClose={() => setShareCard(false)}
          {...shareOfRack({ ...list, owner })}
          link={`${SITE_URL}/u/${owner.username}/${list.slug}`}
          title={`${title} · un rack de ${owner.displayName}`}
          filename={`${list.slug}.png`}
          /* privado no se le puede enseñar a nadie; con enlace, solo quien lo hizo */
          thing={
            list.visibility === "private" || (list.visibility === "unlisted" && !isOwner)
              ? undefined
              : {
                  subject: { listId: list.id },
                  title,
                  subtitle: isOwner ? "Un rack tuyo" : `De ${owner.displayName}`,
                  cover: ground,
                }
          }
        />
      )}

      {list && (
        <CollaboratorsSheet
          open={sharing}
          onClose={() => {
            setSharing(false);
            void load();
          }}
          listId={list.id}
          listTitle={list.title}
          isOwner={isOwner}
        />
      )}
    </Page>
  );
}
