"use client";

import { stepsIn } from "@/lib/steps";
import BackButton from "@/components/ui/BackButton";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "@/components/ui/LayerLink";
import { useParams, useRouter } from "next/navigation";
import { Page } from "@/components/app/AppShell";
import { useToast, ToastIcon } from "@/components/ui/Toast";
import Avatar from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import Verified from "@/components/ui/Verified";
import { IconButton } from "@/components/record/RecordHero";
import EmptyState from "@/components/ui/EmptyState";
import RecordGrid, { RecordTile, SkeletonRecordGrid } from "@/components/record/RecordGrid";
import { useTileSave, useTileSound } from "@/hooks/useRecordTiles";
import RackHero from "./RackHero";
import { many } from "./Facts";
import SplitButton, { ShareTail, SPLIT_TAIL } from "@/components/ui/SplitButton";
import RackMenu from "./RackMenu";
import SaveListButton from "./SaveListButton";
import FollowButton from "./FollowButton";
import ListMetrics from "./ListMetrics";
import { namesOf } from "@/lib/shared-collection";
import CollaboratorsSheet, { CollaboratorFaces } from "./CollaboratorsSheet";
import RecordSheet from "@/components/mobile/RecordSheet";
import Crate from "@/components/ui/Crate";
import { coverFor } from "@/lib/cover";
import { useLibrary } from "@/hooks/useLibrary";
import { useRecordActions } from "@/hooks/useRecordActions";
import { usePlaybackContext } from "@/lib/playback-context";
import ShareSheet from "@/components/ShareSheet";
import SafetyMenu, { useUnblock } from "@/components/safety/SafetyMenu";
import { editRackHref, SITE_URL } from "@/lib/site";
import { openSearch } from "@/lib/search-door";
import { useRepository } from "@/hooks/useRepository";
import { RackLoading } from "./HeroSkeletons";
import { useWarm } from "@/hooks/useWarm";
import { forget, known, learn, NOTHING, readOnce, wholeList } from "@/lib/data/known";
import { useBlocked } from "@/hooks/useSocial";
import { useRelationship } from "@/hooks/useRelationship";
import { useBackTo } from "@/hooks/useBackTo";
import type { Collaborator, ListWithRecord } from "@/lib/data/types";
import type { Vinyl } from "@/lib/types";
import { listTitleFor } from "@/lib/list-title";
import { isOfficial } from "@/lib/official";
import { shareOfRack } from "@/lib/share-rack";

import Skeleton from "@/components/ui/Skeleton";
import { FRAME } from "./frame";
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
 * | you own it        | Editar · ⋯ (compartir, renombrar, eliminar)          |
 * | someone else's    | Guardar · ⋯ (duplicar, compartir, ver perfil)   |
 * | you collaborate   | Editar · ⋯ (compartir, quién lo edita, salir)   |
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
  early = false,
}: {
  /** es el esqueleto de la ruta: pinta lo que se sabe y adelanta la lectura */
  early?: boolean;
  listId?: string;
  ownerId: string;
  slug: string;
  initial?: Partial<ListWithRecord>;
}) {
  const repo = useRepository();
  const path = `/u/${initial?.owner?.username ?? ownerId}/${slug}`;
  /** lo de la otra vez, o lo que sabía la tarjeta que se ha pulsado */
  const before = useWarm(() => known(repo, path), NOTHING);
  const [list, setList] = useState<ListWithRecord | null>(() => wholeList(before.list));
  const [items, setItems] = useState<Vinyl[] | null>(before.items ?? null);
  /** no se ha podido leer, que no es lo mismo que estar vacío */
  const [failed, setFailed] = useState(false);
  /** ya no existe, o no es para ti */
  const [missing, setMissing] = useState(false);
  /** en un rack de antes, quién lo edita: con más de una persona, salen sus caras */
  const [people, setPeople] = useState<Collaborator[]>([]);
  const [attribution, setAttribution] = useState<Record<string, string>>({});
  const [sharing, setSharing] = useState(false);
  /** colaboras en él: puedes añadir discos, y salirte */
  const [helping, setHelping] = useState(false);
  /** the 9:16 card, which is a different thing from inviting a collaborator */
  const [shareCard, setShareCard] = useState(false);
  /** the record whose sheet is open, wherever you found it */
  const [open, setOpen] = useState<Vinyl | null>(null);
  const lib = useLibrary();
  const toast = useToast();
  const router = useRouter();
  const audio = usePlaybackContext();
  const { nowPlaying, playing } = audio;
  const sound = useTileSound();
  const corner = useTileSave(lib);
  const { rel } = useRelationship(ownerId);
  const [blocked, setBlocked] = useBlocked(ownerId);
  const unblock = useUnblock({ id: ownerId, displayName: (list?.owner ?? initial?.owner)?.displayName ?? "esta persona" }, setBlocked);
  // where you came from, when it was one of ours; the owner's profile when it
  // was not — the one destination that is always true for this page
  const cameFrom = useBackTo();
  const record = useRecordActions(lib, open);
  /* el color de la pantalla lo pone el último disco que entró en el cajón */
  const newest = items?.slice(-3).reverse().map((v) => coverFor(v)) ?? before.covers?.slice(0, 3);
  const ground = newest?.[0] ?? null;
  const isOwner = rel?.isYou ?? false;
  /** sin discos */
  const bare = items?.length === 0;

  const handle = initial?.owner?.username;
  const read = useCallback(async (now: boolean) => {
    // el rack y sus discos a la vez, si ya se sabe cuál es
    const [lists, inside] = await readOnce(repo, path, now, () =>
      Promise.all([repo.listsOfProfile(ownerId), listId ? repo.releasesOfList(listId) : null]),
    );
    const listed = lists.find((l) => (listId ? l.id === listId : l.slug === slug));
    // un rack «solo con el enlace», o uno privado que compartes, no sale en el
    // perfil: se pide por su dirección, que es lo que ha traído aquí
    const linked = !listed && handle ? await repo.rackByLink(handle, slug) : null;
    const found = listed ?? linked?.list ?? null;
    if (!found) {
      forget(repo, path);
      setList(null);
      setMissing(true);
      return setItems([]);
    }
    const releases = linked?.releases ?? inside ?? (await repo.releasesOfList(found.id));
    learn(repo, path, { list: found, items: releases });
    setMissing(false);
    setList(found);
    setItems(releases);

    // Who put each record here — only worth asking on a shared list, where the
    // answer is the difference between "our list" and "a pile".
    // En una colección no: compartida es de todos, y no se firma disco a disco.
    if (found.kind !== "custom") return;
    const people = await repo.collaboratorsOf(found.id);
    setPeople(people);
    const editors = people.filter((p) => !p.pending && p.role === "editor");
    const me = editors.length ? await repo.getCurrentProfile() : null;
    setHelping(Boolean(me && editors.some((p) => p.profile.id === me.id)));
    if (people.filter((p) => !p.pending).length > 1) {
      const pairs = await Promise.all(
        releases.map(async (r) => [r.id, (await repo.addedBy(found.id, r.id))?.displayName ?? ""] as const),
      );
      setAttribution(Object.fromEntries(pairs.filter(([, name]) => name)));
    }
  }, [repo, path, ownerId, listId, slug, handle]);
  const load = useCallback(() => read(false), [read]);

  useEffect(() => {
    read(early).catch(() => setFailed(true));
  }, [read, early]);

  const change = (next: ListWithRecord) => {
    learn(repo, path, { list: next });
    setList(next);
  };

  /* Lo que cambias desde la ficha de un disco (quitarlo, borrarlo, deshacerlo)
     se ve aquí en cuanto está guardado. */
  const inside = list && (isOwner || helping) ? lib.idsOf(list.id).join() : null;
  const last = useRef<string | null>(null);
  useEffect(() => {
    const was = last.current;
    last.current = inside;
    if (was !== null && inside !== null && was !== inside) load().catch(() => {});
  }, [inside, load]);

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

  const back = owner && {
    href: cameFrom?.href ?? `/u/${owner.username}`,
    label: `Volver a ${cameFrom && cameFrom.href !== `/u/${owner.username}` ? cameFrom.label : owner.displayName}`,
  };

  /** null mientras no se sabe: un cero es una afirmación, y solo vale si es verdad */
  const discs = items?.length ?? list?.itemCount ?? initial?.itemCount ?? null;
  const count = discs ?? 0;
  const description = list?.description ?? initial?.description;
  const helps = isOwner || helping;
  const editors = people.filter((p) => !p.pending).map((p) => p.profile);
  /** con quién compartes esta colección, si es la tuya */
  const mine = isOwner && list?.kind === "collection";
  const mates = (mine && lib.lists.find((l) => l.id === list.id)?.sharedWith) || [];

  /* lo mismo en las dos cabeceras, la del teléfono y la de escritorio */
  const figures = list && (
    <>
      <ListMetrics listId={list.id} saves={list.saves} likes={list.likes} size="md"
        canLike={!blocked}
        // con enlace, el servidor solo dice quién a quien lo tiene a mano
        people={list.visibility !== "unlisted" || isOwner || helping}
      />
      {/* una sola persona no es compartirlo */}
      {editors.length > 1 && (
        <CollaboratorFaces people={editors} label={`${editors.length} personas`} onOpen={() => setSharing(true)} />
      )}
      {mates.length > 0 && (
        <CollaboratorFaces people={mates} label={`Con ${namesOf(mates)}`} onOpen={() => setSharing(true)} />
      )}
    </>
  );
  const menu = (look: string) =>
    list && (
      <RackMenu
        id={list.id}
        name={title}
        className={look}
        onShare={count > 0 && (isOwner || list.visibility === "public") ? share : undefined}
        onOpenUp={
          isOwner && list.visibility === "private"
            ? async () => {
                const ok = await lib.setListVisibility(list.id, "unlisted");
                if (ok) change({ ...list, visibility: "unlisted" });
                return ok;
              }
            : undefined
        }
        onRename={
          isOwner && list.kind === "custom"
            ? (name) => void lib.renameList(list.id, name).then((ok) => ok && change({ ...list, title: name }))
            : undefined
        }
        what={list.kind === "collection" ? "colección" : undefined}
        shareLabel={mine ? "Compartir enlace" : undefined}
        // se comparte la colección; en un rack, solo se ve quién quedaba dentro
        onPeople={mine || (list.kind === "custom" && people.length > 1) ? () => setSharing(true) : undefined}
        peopleLabel={mine ? (mates.length ? "Con quién la compartes" : "Compartir con alguien") : undefined}
        onDelete={
          isOwner && list.kind === "custom"
            ? () =>
                void lib.deleteList(list.id).then((ok) => {
                  if (!ok) return;
                  toast.show(`«${title}» eliminado`, { media: { icon: ToastIcon.trash } });
                  router.replace(`/u/${owner?.username ?? ""}`);
                })
            : undefined
        }
        canLeave={helping}
      />
    );
  const tail = list && (
    <>
      {/* vacío no hay nada que compartir */}
      {count > 0 && <ShareTail label="Compartir" onClick={share} />}
      {owner && (
        <SafetyMenu target="list" id={list.id} person={owner} blocked={blocked} onBlocked={setBlocked} look="tail" />
      )}
    </>
  );
  const primary =
    list &&
    owner &&
    (helps ? (
      <SplitButton variant="secondary" href={editRackHref(list.id)} tail={menu(`${SPLIT_TAIL} !text-current`)}>
        Editar
      </SplitButton>
    ) : blocked ? (
      <SplitButton variant="secondary" onClick={() => void unblock()} tail={tail}>
        Desbloquear
      </SplitButton>
    ) : list.kind === "collection" ? (
      /* la colección de alguien no se guarda: se le sigue; a la casa, ni eso */
      isOfficial(owner.id) ? (
        count > 0 && (
          <Button variant="secondary" onClick={share}>
            Compartir
          </Button>
        )
      ) : (
      <FollowButton profileId={owner.id} displayName={owner.displayName} tail={tail} />
      )
    ) : (
      <SaveListButton listId={list.id} ownerName={owner.displayName} tail={tail} />
    ));

  return (
    <Page width="full" bar={list && back ? { title, back } : undefined} onRefresh={load}>
      {/* La cabecera de un perfil, con un rack: ver RackHero. El color de la
          sala lo pone lo que hay dentro (globals.css, `person-ground`). */}
      <header className={`relative mb-6 sm:mb-8 ${missing ? "hidden" : ""}`}>
        {ground && (
          <div aria-hidden className="person-ground left-1/2 w-screen -translate-x-1/2">
            <RetryImg src={ground} alt="" className="h-full w-full scale-125 object-cover blur-3xl" />
          </div>
        )}
        <RackHero
          title={title}
          description={description}
          owner={owner}
          back={back && <BackButton {...back} />}
          facts={
            <>
              {discs !== null && <span>{many(discs, "disco", "discos")}</span>}
              {figures}
            </>
          }
          covers={bare || (failed && !newest) ? [] : newest}
          note={blocked && !isOwner ? "Tienes bloqueada a esta persona." : null}
          primary={primary}
        />

        {/* En el teléfono, centrado: el cajón arriba y lo demás es su pie. */}
        <div className={`md:hidden ${FRAME} relative text-center sm:text-left ${bare ? "!pt-16" : "sm:max-lg:pt-16"}`}>
          {back && <BackButton {...back} className="absolute left-3 top-3 z-10 sm:left-4 sm:top-4" />}
          {/* sin discos no hay cajón que enseñar: el dibujo de abajo ya lo dice */}
          <div className={`mx-auto w-[62%] max-w-[15rem] sm:w-full sm:pr-3 ${bare ? "hidden" : ""}`}>

            {!newest && !failed ? (
              <Skeleton className="aspect-square w-full" />
            ) : (
              <Crate covers={newest ?? []} />
            )}
          </div>

        <div className="min-w-0 sm:col-span-3">
          <h1 className="text-balance break-words text-title font-medium text-paper">{title}</h1>

          {description && (
            <p className="mx-auto mt-3 max-w-[60ch] text-pretty text-sub leading-relaxed text-content-secondary sm:mx-0">
              {description}
            </p>
          )}

          {/* De quién es y cuánto hay: una línea, y las dos cifras detrás. */}
          <div className="mt-4 flex flex-wrap items-center justify-center sm:justify-start gap-x-3.5 gap-y-2.5">
            {owner && (
              <Link
                href={`/u/${owner.username}`}
                known={{ profile: owner }}
                className="pressable hit flex items-center gap-2 text-sub text-content-secondary transition-colors hover:text-paper"
              >
                <Avatar
                  name={owner.displayName}
                  handle={owner.username}
                  src={owner.avatarUrl}
                  size="sm"
                />
                {owner.displayName}
                {isOfficial(owner.id) && <Verified size={13} className="text-accent" />}
              </Link>
            )}
            {discs !== null && (
              <>
                <span aria-hidden className="text-content-faint">·</span>
                <span className="text-sub text-content-muted">{many(discs, "disco", "discos")}</span>
              </>
            )}
            {figures}
          </div>

          {/**
           * La misma botonera que un disco: una acción con nombre y los
           * redondos al lado. Lo que cambia por quién eres es lo que dice el
           * botón, nunca la forma — y nunca hay un botón desactivado
           * explicando lo que podrías hacer si fueras otro.
           */}
          <div className="mt-6 flex items-center justify-center gap-3 sm:justify-start">
            {list && (isOwner || helping) ? (
              <>
                <Link
                  href={editRackHref(list.id)}
                  // vacío, lo principal es «Añadir discos», debajo
                  className={`pressable flex h-12 min-w-0 max-w-[200px] flex-1 items-center justify-center rounded-full px-5 text-sub font-medium ${
                    bare ? "bg-fill text-paper transition-colors hover:bg-fill-strong" : "bg-paper text-ink"
                  }`}
                >
                  Editar
                </Link>
                {/* el mismo menú que en la columna, y en el mismo orden */}
                {menu("h-12 w-12 rounded-full bg-fill hover:bg-fill-strong")}
              </>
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

            {/* vacío no hay nada que compartir; en los tuyos va en los tres puntos */}
            {!isOwner && !helping && count > 0 && (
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
            )}

            {!isOwner && owner && list && (
              <SafetyMenu target="list" id={list.id} person={owner} blocked={blocked} onBlocked={setBlocked} look="button" />
            )}

          </div>
          {/* por qué faltan «Guardar» y el corazón; se deshace en el «…» */}
          {blocked && !isOwner && (
            <p className="mt-4 text-sub text-content-muted">Tienes bloqueada a esta persona.</p>
          )}
        </div>
        </div>
      </header>

      <div>
        {items === null && failed ? (
          <EmptyState
            title="No hemos podido abrir este rack"
            body="Comprueba la conexión e inténtalo otra vez."
            action={{ label: "Reintentar", onClick: retry }}
          />
        ) : items === null ? (
          <SkeletonRecordGrid n={Math.min(count || 10, 15)} />
        ) : missing ? (
          <EmptyState
            title="Este rack ya no está disponible"
            body="Se ha eliminado o ha dejado de compartirse."
            action={{ label: "Explorar otros racks", href: "/explorar" }}
          />
        ) : items.length === 0 && !isOwner && !helping && (list?.itemCount ?? 0) > 0 ? (
          /* te han invitado y no has contestado: se sabe que hay discos, pero no cuáles */
          <EmptyState
            title="Todavía no puedes ver este rack"
            body="Si te han invitado a editarlo, acepta la invitación en Actividad."
            action={{ label: "Ir a Actividad", href: "/actividad" }}
          />
        ) : items.length === 0 ? (
          <EmptyState
            art="records"
            title="Este rack está vacío"
            body={
              isOwner || helping
                ? "Elige discos de tu colección, o busca uno nuevo."
                : blocked
                  ? "Quien lo hizo todavía no ha añadido ningún disco."
                  : "Quien lo hizo todavía no ha añadido ningún disco. Guárdalo para enterarte cuando lo haga."
            }
            action={
              list && (isOwner || helping)
                ? { label: "Añadir discos", href: editRackHref(list.id) }
                : { label: "Explorar otros racks", href: "/explorar" }
            }
            secondary={
              isOwner || helping ? { label: "Buscar un disco", onClick: () => openSearch() } : undefined
            }
          />
        ) : (
          <RecordGrid>
            {items.map((v, i) => (
              <RecordTile
                key={v.id}
                vinyl={v}
                title={v.title}
                subtitle={v.artist}
                eager={i < 5}
                onOpen={() => setOpen(v)}
                {...sound.of(v)}
                corner={isOwner ? null : corner(v)}
                /* attribution only where it means something: on a shared list */
                note={attribution[v.id] ? `lo puso ${attribution[v.id]}` : null}
              />
            ))}
          </RecordGrid>
        )}
      </div>

      {/* Playing, and saving into a list of your own, work here exactly as
          they do on your own shelf. Taking a record OUT is the one thing that
          does not: those two rows act on your collection, and this is not it. */}
      <RecordSheet
        {...record}
        steps={stepsIn(items, open?.id, setOpen)}
        onClose={() => setOpen(null)}
        playing={playing && nowPlaying?.id === open?.id}
        onTogglePlay={(v) => (nowPlaying?.id === v.id ? audio.toggleCurrent() : audio.play(v))}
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
            load().catch(() => {});
          }}
          listId={list.id}
          listTitle={list.title}
          kind={list.kind}
          isOwner={isOwner}
        />
      )}
    </Page>
  );
}

/** El rack con lo que sabía la tarjeta pulsada; sin nada, su forma. */
export function LoadingRack() {
  const repo = useRepository();
  const { username, list: slug } = useParams<{ username: string; list: string }>();
  const { list } = useWarm(() => known(repo, `/u/${username}/${slug}`), NOTHING);
  return list?.owner ? (
    <ListView listId={list.id} ownerId={list.owner.id} slug={slug} initial={list} early />
  ) : (
    <RackLoading />
  );
}
