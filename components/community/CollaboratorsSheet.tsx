"use client";

import { useCallback, useEffect, useState } from "react";
import Avatar from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import Sheet from "@/components/ui/Sheet";
import Confirm from "@/components/ui/Confirm";
import { useToast, ToastIcon } from "@/components/ui/Toast";
import { resetRepository } from "@/lib/data";
import { useRepository } from "@/hooks/useRepository";
import type { Collaborator, ListKind, Profile, ShallowProfile } from "@/lib/data/types";
import { afterSharing, namesOf } from "@/lib/shared-collection";
import PersonRow from "./PersonRow";
import { SkeletonRows } from "@/components/ui/Skeleton";

/**
 * Compartir la colección con alguien, y quién la comparte ya.
 *
 * Al aceptar, las dos colecciones son una: cualquiera añade y quita, y nadie es
 * su dueño. Por eso no se dice quién la creó, y salir es lo mismo para todos:
 * «Dejar de compartir», y cada uno se queda con sus discos. «Quitar» a alguien
 * solo sale siendo tres o más: siendo dos sería el mismo gesto dos veces.
 *
 * La invitación está pendiente hasta que se contesta, y se ve como tal: quien
 * la mandó puede retirarla, y no hay nada junto todavía.
 *
 * Se invita eligiendo a la persona, no recordando su usuario: primero sale la
 * gente a la que sigues y la que te sigue, y escribiendo se busca a cualquiera.
 *
 * Con un rack (`kind` distinto de `collection`) solo enseña quién lo edita: de
 * cuando se podía invitar a uno. Ya no se invita a nadie, pero quien está puede
 * salir, y su dueño puede quitarle.
 */
export default function CollaboratorsSheet({
  open,
  onClose,
  listId,
  listTitle,
  kind = "custom",
  isOwner,
  myId: given,
}: {
  open: boolean;
  onClose: () => void;
  listId: string;
  listTitle: string;
  /** `collection`, tu colección; lo demás, un rack de antes */
  kind?: ListKind;
  isOwner: boolean;
  /** si no se sabe, se pregunta */
  myId?: string;
}) {
  const together = kind === "collection";
  const repo = useRepository();
  const toast = useToast();
  const [people, setPeople] = useState<Collaborator[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  /** a quién se está invitando ahora mismo */
  const [sending, setSending] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [removing, setRemoving] = useState<Collaborator | null>(null);
  const [asked, setAsked] = useState("");
  const myId = given || asked;
  useEffect(() => {
    if (!open || given) return;
    let alive = true;
    repo
      .getCurrentProfile()
      .then((p) => alive && setAsked(p?.id ?? ""))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [open, given, repo]);

  const load = useCallback(() => {
    setFailed(false);
    repo
      .collaboratorsOf(listId)
      .then(setPeople)
      .catch(() => setFailed(true));
  }, [repo, listId]);

  useEffect(() => {
    if (open) load();
    else setQuery("");
  }, [open, load]);

  /** a quién conoces: lo que se enseña antes de escribir nada */
  const [known, setKnown] = useState<Profile[]>([]);
  const [blocked, setBlocked] = useState<string[]>([]);
  useEffect(() => {
    if (!open || !together || !myId) return;
    let alive = true;
    Promise.all([repo.followingOf(myId), repo.followersOf(myId)])
      .then(([a, b]) => {
        if (!alive) return;
        setKnown([...a, ...b].filter((p, i, all) => all.findIndex((x) => x.id === p.id) === i));
      })
      .catch(() => {});
    repo
      .blockedProfiles()
      .then((all) => alive && setBlocked(all.map((p) => p.id)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [repo, open, together, myId]);

  /** null: aún no ha contestado el servidor a lo que hay escrito */
  const [found, setFound] = useState<Profile[] | null>(null);
  const [lost, setLost] = useState(false);
  const term = query.trim().replace(/^@/, "");
  useEffect(() => {
    setFound(null);
    setLost(false);
    if (!term) return;
    let alive = true;
    const t = setTimeout(() => {
      repo
        .searchProfiles(term)
        .then((all) => alive && setFound(all))
        .catch(() => alive && setLost(true));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [repo, term]);

  /** en la colección no sales tú: es con quién la compartes */
  const shown = together ? people?.filter((c) => c.profile.id !== myId && c.role !== "owner") : people;
  const mates = together ? (shown ?? []).filter((c) => !c.pending).map((c) => c.profile) : [];

  const inside = new Set([myId, ...blocked, ...(people ?? []).map((c) => c.profile.id)]);
  // compartiéndola ya, sumar a alguien es raro: la gente sale al escribir
  const candidates = (term ? (found ?? []) : mates.length ? [] : known).filter((p) => !inside.has(p.id)).slice(0, 8);
  /** a quien se busca ya está dentro: se dice, en vez de «nadie» */
  const already = term && found?.find((p) => (people ?? []).some((c) => c.profile.id === p.id));

  const invite = async (p: Profile) => {
    if (sending) return;
    setSending(p.id);
    try {
      const res = await repo.inviteCollaborator(listId, p.username);
      if (!res.ok) {
        toast.show(res.error ?? "No se ha podido invitar.", { tone: "error" });
        return;
      }
      setQuery("");
      toast.show(`Invitación enviada a ${p.displayName}. Le llega a su Actividad.`, {
        media: { icon: ToastIcon.person },
      });
    } catch {
      toast.show("No se ha enviado la invitación. Inténtalo otra vez.", { tone: "error" });
    } finally {
      setSending(null);
      load();
    }
  };

  const remove = async (c: Collaborator) => {
    try {
      await repo.removeCollaborator(listId, c.profile.id);
    } catch {
      toast.show(
        c.pending
          ? "No se ha retirado la invitación. Inténtalo otra vez."
          : `No se ha quitado a ${c.profile.displayName}. Inténtalo otra vez.`,
        { tone: "error" },
      );
      return;
    }
    setPeople((prev) => prev?.filter((p) => p.profile.id !== c.profile.id) ?? prev);
    // sus discos salen de la colección: se relee
    if (together && !c.pending) resetRepository();
    toast.show(c.pending ? "Invitación retirada" : `${c.profile.displayName} ya no ${together ? "la comparte" : "edita el rack"}`, { media: { icon: ToastIcon.person } });
  };

  const iCollaborate = people?.some((p) => p.profile.id === myId && p.role === "editor");

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title={together ? "Compartir colección" : "Quién lo edita"}
        subtitle={together ? "Vuestros discos, en una sola colección" : listTitle}
        size={together ? "page" : "auto"}
        width={420}
      >
        {/* quién hay ya, antes que a quién más */}
        {people === null && !failed && (
          <div className="px-5 py-3">
            <SkeletonRows n={2} />
          </div>
        )}
        {failed && (
          <div className="flex items-center justify-between gap-3 px-5 py-4">
            <p className="text-sub text-content-muted">
              {together ? "No hemos podido cargar con quién la compartes." : "No hemos podido cargar quién lo edita."}
            </p>
            <Button size="sm" onClick={load}>
              Reintentar
            </Button>
          </div>
        )}
        {Boolean(shown?.length) && (
          <ul className={`px-5 py-2 ${together ? "border-b border-line" : ""}`}>
            {shown?.map((c) => (
              <li key={c.profile.id} className="flex items-center gap-3 py-2.5">
                <Avatar
                  name={c.profile.displayName}
                  handle={c.profile.username}
                  src={c.profile.avatarUrl}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-body ${c.pending ? "text-content-muted" : "text-paper"}`}>
                    {c.profile.displayName}
                    {c.profile.id === myId && <span className="text-content-muted"> · tú</span>}
                  </p>
                  <p className="truncate text-sub text-content-muted">
                    {c.pending
                      ? "Invitación sin contestar"
                      : together
                        ? "Comparte la colección"
                        : c.role === "owner"
                          ? "El rack es suyo"
                          : "Añade discos y quita los que pone"}
                  </p>
                </div>
                {(together ? c.pending || mates.length > 1 : isOwner && c.role !== "owner") && (
                  <button
                    onClick={() => setRemoving(c)}
                    className="pressable shrink-0 px-2 py-2 text-sub text-content-muted transition-colors hover:text-danger"
                  >
                    {c.pending ? "Cancelar" : "Quitar"}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {together && (
          <section className="pb-2 pt-4">
            <div className="px-5">
              <label htmlFor="collab-who" className="label text-content-muted">
                {mates.length ? "Con quién más" : "Con quién"}
              </label>
              <input
                id="collab-who"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="search"
                placeholder="Nombre o @usuario"
                className="mt-2 h-11 w-full rounded-field border border-line-strong bg-transparent px-3 text-body text-paper outline-none placeholder:text-content-faint focus:border-line-focus"
              />
              <p className="mt-2 text-caption leading-relaxed text-content-muted">
                Le llega a su Actividad. Cuando acepte, vuestras colecciones se juntan en una.
              </p>
            </div>
            <ul className="mt-1 px-5" aria-live="polite">
              {candidates.map((p) => (
                <li key={p.id}>
                  <PersonRow
                    profile={p}
                    onNavigate={onClose}
                    trailing={
                      <Button
                        size="sm"
                        variant="primary"
                        loading={sending === p.id}
                        onClick={() => void invite(p)}
                        aria-label={`Invitar a ${p.displayName}`}
                      >
                        Invitar
                      </Button>
                    }
                  />
                </li>
              ))}
            </ul>
            {term && candidates.length === 0 && (
              <p role="status" className="px-5 py-3 text-sub text-content-muted">
                {lost
                  ? "No hemos podido buscar. Comprueba la conexión y vuelve a escribirlo."
                  : found === null
                    ? "Buscando…"
                    : already
                      ? `${already.displayName} ya está aquí arriba.`
                      : `Nadie en Rackr con «${term}».`}
              </p>
            )}
          </section>
        )}

        {together && (
          <div className="border-t border-line px-5 py-3.5">
            <p className="text-caption leading-relaxed text-content-muted">
              Cualquiera añade y quita discos, y lo que se quita se quita para todos. Los repetidos salen una vez. Los
              deseos y los racks siguen siendo de cada uno.
            </p>
            {mates.length > 0 && (
              <Button variant="danger" block className="mb-1.5 mt-4" onClick={() => setLeaving(true)}>
                Dejar de compartir
              </Button>
            )}
          </div>
        )}

        {!together && !isOwner && iCollaborate && (
          <div className="border-t border-line px-5 py-4">
            <Button variant="danger" block onClick={() => setLeaving(true)}>
              Salir del rack
            </Button>
          </div>
        )}
      </Sheet>

      <StopSharing
        open={together && leaving}
        onClose={() => setLeaving(false)}
        onLeft={onClose}
        listId={listId}
        people={mates}
      />
      <LeaveRack
        open={!together && leaving}
        onClose={() => setLeaving(false)}
        onLeft={onClose}
        listId={listId}
        listTitle={listTitle}
      />
      <Confirm
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        title={
          removing?.pending
            ? `¿Retirar la invitación a ${removing.profile.displayName}?`
            : `¿Quitar a ${removing?.profile.displayName ?? ""}?`
        }
        body={
          removing?.pending
            ? "Ya no podrá aceptarla. Puedes volver a invitar cuando quieras."
            : together
              ? "Dejará de compartir la colección y se queda con sus discos. Los que solo tenga esa persona dejarán de verse aquí."
              : "Dejará de poder editar este rack. Los discos que añadió se quedan."
        }
        confirmLabel={removing?.pending ? "Retirar" : "Quitar"}
        cancelLabel={removing?.pending ? "Dejarla" : undefined}
        onConfirm={() => removing && void remove(removing)}
      />
    </>
  );
}

/**
 * Dejar de colaborar en un rack: la pregunta y el gesto, para todas las puertas.
 *
 * Quien pulsa «Salir del rack» ya ha dicho lo que quiere; pasar antes por la
 * lista de personas era pulsarlo dos veces.
 */
export function LeaveRack({
  open,
  onClose,
  onLeft,
  listId,
  listTitle,
}: {
  open: boolean;
  onClose: () => void;
  onLeft?: () => void;
  listId: string;
  listTitle: string;
}) {
  const repo = useRepository();
  const toast = useToast();

  const leave = async () => {
    try {
      await repo.leaveList(listId);
    } catch {
      toast.show("No has salido del rack. Inténtalo otra vez.", { tone: "error" });
      return;
    }
    onLeft?.();
    // ya no es uno de tus racks: la estantería se relee sin él
    resetRepository();
    toast.show(`Has salido de ${listTitle}`, { media: { icon: ToastIcon.list } });
  };

  return (
    <Confirm
      open={open}
      onClose={onClose}
      title={`¿Salir de «${listTitle}»?`}
      body="Dejarás de poder editarlo y saldrá de tu estantería. Los discos que añadiste se quedan en el rack."
      confirmLabel="Salir"
      onConfirm={() => void leave()}
    />
  );
}

/** Dejar de compartir la colección: igual para quien invitó que para quien aceptó. */
function StopSharing({
  open,
  onClose,
  onLeft,
  listId,
  people,
}: {
  open: boolean;
  onClose: () => void;
  onLeft: () => void;
  listId: string;
  people: ShallowProfile[];
}) {
  const repo = useRepository();
  const toast = useToast();
  const leave = async () => {
    try {
      await repo.leaveList(listId);
    } catch {
      toast.show("Seguís compartiendo la colección: no se ha guardado. Inténtalo otra vez.", { tone: "error" });
      return;
    }
    onLeft();
    // la colección vuelve a ser solo la tuya: se relee
    resetRepository();
    toast.show("Ya no compartes la colección", { media: { icon: ToastIcon.person } });
  };
  return (
    <Confirm
      open={open}
      onClose={onClose}
      title={`Dejarás de compartir con ${namesOf(people)}`}
      body={afterSharing(people)}
      confirmLabel="Dejar de compartir"
      onConfirm={() => void leave()}
    />
  );
}

/**
 * Las caras de con quién se comparte, y quiénes son: «Con Marta» en la
 * colección, «3 personas» en un rack de antes. Dentro de otro botón (sin
 * `onOpen`) solo se enseña.
 */
export function CollaboratorFaces({
  people,
  label,
  onOpen,
}: {
  people: ShallowProfile[];
  label: string;
  onOpen?: () => void;
}) {
  if (people.length === 0) return null;
  const look = "flex items-center gap-2 text-sub text-content-muted";
  const inside = (
    <>
      <span className="flex -space-x-2">
        {people.slice(0, 3).map((p) => (
          <span key={p.id} className="rounded-full ring-2 ring-surface">
            <Avatar name={p.displayName} handle={p.username} src={p.avatarUrl} size="xs" />
          </span>
        ))}
      </span>
      <span>{label}</span>
    </>
  );
  if (!onOpen) return <span className={look}>{inside}</span>;
  return (
    <button type="button" onClick={onOpen} aria-haspopup="dialog" className={`pressable hit-y ${look} transition-colors hover:text-paper`}>
      {inside}
    </button>
  );
}
