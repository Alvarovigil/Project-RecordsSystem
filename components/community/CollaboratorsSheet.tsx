"use client";

import { useCallback, useEffect, useState } from "react";
import Avatar from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import Sheet from "@/components/ui/Sheet";
import Confirm from "@/components/ui/Confirm";
import { useToast, ToastIcon } from "@/components/ui/Toast";
import { resetRepository } from "@/lib/data";
import { useRepository } from "@/hooks/useRepository";
import type { Collaborator, Profile } from "@/lib/data/types";
import PersonRow from "./PersonRow";
import { SkeletonRows } from "@/components/ui/Skeleton";

/**
 * Making a list with someone else.
 *
 * Three decisions, each one a place other apps leave a dead end:
 *
 * **The invitation is pending until it is answered.** Adding someone shows them
 * greyed out with "invitación enviada" rather than as a member. Showing them as
 * a collaborator immediately is a small lie, and the moment they never accept,
 * the owner is looking at a list of people who were never there.
 *
 * **A collaborator adds and removes records; only the owner touches the list
 * itself.** Renaming, deleting and inviting stay with one person. If joining a
 * list meant someone could delete it, nobody would ever invite anybody — the
 * asymmetry is what makes the feature usable, not a limitation of it.
 *
 * **Leaving is always available, and it is not the same as being removed.**
 * The owner's menu says "Quitar"; yours says "Salir del rack". Both exist,
 * both are honest about who is doing what.
 *
 * Se invita eligiendo a la persona, no recordando su usuario: primero sale la
 * gente a la que sigues y la que te sigue, y escribiendo se busca a cualquiera.
 * Y se dice qué pasa después: le llega a su Actividad y tiene que aceptar.
 */
export default function CollaboratorsSheet({
  open,
  onClose,
  listId,
  listTitle,
  isOwner,
  myId: given,
}: {
  open: boolean;
  onClose: () => void;
  listId: string;
  listTitle: string;
  isOwner: boolean;
  /** si no se sabe, se pregunta */
  myId?: string;
}) {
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
    if (!open || !isOwner || !myId) return;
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
  }, [repo, open, isOwner, myId]);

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

  const inside = new Set([myId, ...blocked, ...(people ?? []).map((c) => c.profile.id)]);
  const candidates = (term ? (found ?? []) : known).filter((p) => !inside.has(p.id)).slice(0, 8);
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
          : `${c.profile.displayName} sigue pudiendo editar: no se ha guardado.`,
        { tone: "error" },
      );
      return;
    }
    setPeople((prev) => prev?.filter((p) => p.profile.id !== c.profile.id) ?? prev);
    toast.show(c.pending ? "Invitación retirada" : `${c.profile.displayName} ya no colabora`, { media: { icon: ToastIcon.person } });
  };

  const iCollaborate = people?.some((p) => p.profile.id === myId && p.role === "editor");

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title="Quién puede editar"
        subtitle={listTitle}
        size="auto"
        width={420}
      >
        {isOwner && (
          <section className="border-b border-line pb-2 pt-4">
            <div className="px-5">
              <label htmlFor="collab-who" className="label text-content-muted">
                Invitar a alguien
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
                className="mt-2 h-11 w-full rounded-control border border-line-strong bg-transparent px-3 text-body text-paper outline-none placeholder:text-content-faint focus:border-line-focus"
              />
              <p className="mt-2 text-caption leading-relaxed text-content-muted">
                Le llegará a su Actividad. Cuando acepte, podrá añadir discos a este rack.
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
                      ? `${already.displayName} ya está en la lista de abajo.`
                      : `Nadie en Rackr con «${term}».`}
              </p>
            )}
          </section>
        )}

        {people === null && !failed && (
          <div className="px-5 py-3">
            <SkeletonRows n={2} />
          </div>
        )}
        {failed && (
          <div className="flex items-center justify-between gap-3 px-5 py-4">
            <p className="text-sub text-content-muted">No hemos podido cargar quién lo edita.</p>
            <Button size="sm" onClick={load}>
              Reintentar
            </Button>
          </div>
        )}
        <ul className="px-5 py-2">
          {(people ?? []).map((c) => (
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
                  {c.role === "owner"
                    ? "Lo creó"
                    : c.pending
                      ? "Invitación enviada, sin contestar"
                      : "Añade discos y quita los que pone"}
                </p>
              </div>
              {isOwner && c.role !== "owner" && (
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

        {/* what an editor can and cannot do, stated once, so nobody has to
            discover it by pressing something that isn't there */}
        {isOwner && (
          <p className="border-t border-line px-5 py-3.5 text-caption leading-relaxed text-content-muted">
            Quien colabora añade discos y quita los que ha puesto. Renombrar el rack, eliminarlo o
            invitar a más gente sigue siendo cosa tuya.
          </p>
        )}

        {!isOwner && iCollaborate && (
          <div className="border-t border-line px-5 py-4">
            <Button variant="danger" block onClick={() => setLeaving(true)}>
              Salir del rack
            </Button>
          </div>
        )}
      </Sheet>

      <LeaveRack
        open={leaving}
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
            : "Dejará de poder editar este rack. Lo que ya añadió se queda."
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

/** The faces on a shared list's header — the cheapest way to say "this is shared". */
export function CollaboratorFaces({
  listId,
  onOpen,
}: {
  listId: string;
  onOpen: () => void;
}) {
  const repo = useRepository();
  const [people, setPeople] = useState<Collaborator[]>([]);

  useEffect(() => {
    let alive = true;
    repo
      .collaboratorsOf(listId)
      .then((all) => alive && setPeople(all.filter((c) => !c.pending)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [repo, listId]);

  // one person is not a collaboration, and saying so would be noise
  if (people.length < 2) return null;

  return (
    <button
      onClick={onOpen}
      className="pressable flex items-center gap-2 text-sub text-content-muted transition-colors hover:text-paper"
    >
      <span className="flex -space-x-2">
        {people.slice(0, 3).map((c) => (
          <span key={c.profile.id} className="rounded-full ring-2 ring-surface">
            <Avatar
              name={c.profile.displayName}
              handle={c.profile.username}
              src={c.profile.avatarUrl}
              size="xs"
            />
          </span>
        ))}
      </span>
      <span>
        {people.length} {people.length === 1 ? "persona" : "personas"}
      </span>
    </button>
  );
}
