"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { editRackHref, LIBRARY_EVENT, OPENED } from "@/lib/site";
import { leaveLayers } from "./useBackToClose";
import { useRepository } from "./useRepository";
import { useIsVisitor } from "./useSession";
import { clearShownNotifications, onPushArrived, setIconBadge } from "@/lib/platform";
import { useToast } from "@/components/ui/Toast";
import type { Notification, LibraryRepository } from "@/lib/data/types";

/**
 * What is waiting for you.
 *
 * Kept apart from the feed on purpose. The feed is ambient — you dip into it
 * and it is fine to miss things. This is addressed to you personally, and one
 * of these can be a question you have to answer, so it gets its own count and
 * its own read state.
 *
 * Una sola copia para todos: la campana, el panel, la barra del teléfono, las
 * invitaciones de Actividad y el número del icono dicen siempre lo mismo. It
 * polls nothing: se relee al volver a la app y cuando llega un aviso con ella
 * abierta.
 */
type Store = { items: Notification[] | null; failed: boolean };
const EMPTY: Store = { items: null, failed: false };
let store = EMPTY;
let owner: LibraryRepository | null = null;
/** una lectura que salió antes de un cambio no lo deshace al llegar */
let round = 0;
const subs = new Set<() => void>();

function set(next: Store) {
  store = next;
  if (next.items) setIconBadge(unreadOf(next.items));
  subs.forEach((f) => f());
}
const patch = (change: (n: Notification) => Notification) => {
  round++;
  if (store.items) set({ ...store, items: store.items.map(change) });
};
const unreadOf = (items: Notification[] | null) => (items ?? []).filter((n) => !n.read).length;

function refresh() {
  const repo = owner;
  if (!repo) return;
  const mine = ++round;
  repo.notifications().then(
    (items) => {
      if (mine !== round) return;
      set({ items, failed: false });
      readOpened(repo);
    },
    () => {
      // lo que ya se veía se queda: sin red no es sin avisos
      if (mine === round) set({ ...store, failed: true });
    },
  );
}

async function markRead(repo: LibraryRepository, ids?: string[]) {
  // optimistic: the dot must go out the instant you open it, or you spend the
  // whole visit wondering whether it registered
  patch((n) => (!ids || ids.includes(n.id) ? { ...n, read: true } : n));
  if (unreadOf(store.items) === 0) void clearShownNotifications();
  // sin aviso si falla: vuelve a salir sin leer, y se puede repetir
  await repo.markNotificationsRead(ids).catch(refresh);
}

/** se ha llegado tocando una en el móvil */
function readOpened(repo: LibraryRepository) {
  const url = new URL(window.location.href);
  const id = url.searchParams.get(OPENED);
  if (!id) return;
  url.searchParams.delete(OPENED);
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  if (store.items?.some((n) => n.id === id && !n.read)) void markRead(repo, [id]);
}

let unhear = () => {};
function subscribe(fn: () => void) {
  if (subs.size === 0) {
    window.addEventListener("focus", refresh);
    unhear = onPushArrived(refresh);
  }
  subs.add(fn);
  return () => {
    subs.delete(fn);
    if (subs.size > 0) return;
    window.removeEventListener("focus", refresh);
    unhear();
  };
}

function useStore() {
  const repo = useRepository();
  // Sin sesión los avisos son los sembrados de ejemplo («Teo te sigue»…):
  // un punto rojo por cosas que no le han pasado a nadie es una mentira.
  // El visitante no tiene avisos.
  const visitor = useIsVisitor();
  const now = useSyncExternalStore(subscribe, () => store, () => EMPTY);
  useEffect(() => {
    if (visitor) {
      owner = null;
      round++;
      if (store !== EMPTY) set(EMPTY);
      setIconBadge(0);
    } else if (owner !== repo) {
      owner = repo;
      if (store !== EMPTY) set(EMPTY);
      refresh();
    }
  }, [repo, visitor]);
  return { repo, now: visitor ? EMPTY : now };
}

export function useNotifications() {
  const { repo, now } = useStore();
  const toast = useToast();
  const router = useRouter();
  const { items, failed } = now;

  const respond = useCallback(
    async (id: string, accept: boolean) => {
      const mark = (actionable: boolean) =>
        patch((n) => (n.id === id ? { ...n, actionable, read: !actionable } : n));
      const invite = store.items?.find((n) => n.id === id);
      mark(false);
      let answer: "ok" | "gone";
      try {
        answer = await repo.respondToInvite(id, accept);
      } catch (e) {
        // la pregunta sigue sin contestar: vuelve a estar delante
        mark(true);
        // si no se puede (ya compartes la tuya), el porqué viene escrito; si ha fallado, no
        const why = e instanceof Error && e.name === "InviteError" ? e.message : null;
        toast.show(why ?? "No se ha enviado tu respuesta. Inténtalo otra vez.", { tone: "error" });
        return;
      }
      refresh();
      const rack = invite?.listTitle ? `«${invite.listTitle}»` : "el rack";
      if (!accept) return toast.show("Invitación rechazada");
      if (answer === "gone")
        return toast.show(`${invite?.actor.displayName ?? "Quien te invitó"} ha retirado la invitación`);
      // ya es uno de tus racks: la biblioteca se relee con él
      window.dispatchEvent(new CustomEvent(LIBRARY_EVENT));
      if (invite?.listKind === "collection")
        return toast.show(`Ya compartes la colección con ${invite.actor.displayName}`, {
          action: { label: "Ver", onClick: () => leaveLayers(() => router.push("/coleccion")) },
        });
      const listId = invite?.listId;
      toast.show(`Ya puedes editar ${rack}`, {
        action: listId
          ? { label: "Abrir", onClick: () => leaveLayers(() => router.push(editRackHref(listId))) }
          : undefined,
      });
    },
    [repo, toast, router],
  );

  return {
    items,
    failed: failed && items === null,
    unread: unreadOf(items),
    /** sin `ids`, todas */
    markRead: useCallback((ids?: string[]) => markRead(repo, ids), [repo]),
    respond,
    reload: refresh,
  };
}

/** Just the number, for the bars. */
export function useUnreadCount() {
  return unreadOf(useStore().now.items);
}
