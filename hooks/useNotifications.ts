"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { editRackHref, LIBRARY_EVENT } from "@/lib/site";
import { leaveLayers } from "./useBackToClose";
import { useRepository } from "./useRepository";
import { useIsVisitor } from "./useSession";
import { useToast } from "@/components/ui/Toast";
import type { Notification } from "@/lib/data/types";

/** la pantalla de avisos y el punto de la barra son dos lecturas: esto las une */
const READ_EVENT = "rackr:avisos-leidos";

/**
 * What is waiting for you.
 *
 * Kept apart from the feed on purpose. The feed is ambient — you dip into it
 * and it is fine to miss things. This is addressed to you personally, and one
 * of these can be a question you have to answer, so it gets its own count, its
 * own read state, and a dot that only clears when you have actually looked.
 */
export function useNotifications() {
  const repo = useRepository();
  const toast = useToast();
  const router = useRouter();
  const [items, setItems] = useState<Notification[] | null>(null);

  const load = useCallback(() => {
    repo
      .notifications()
      .then(setItems)
      .catch(() => setItems([]));
  }, [repo]);

  useEffect(load, [load]);

  const markRead = useCallback(async () => {
    // optimistic: the dot must go out the instant you open the screen, or you
    // spend the whole visit wondering whether it registered
    setItems((prev) => prev?.map((n) => ({ ...n, read: true })) ?? prev);
    // sin aviso: nadie lo ha pedido, y se vuelve a intentar al entrar otra vez
    window.dispatchEvent(new CustomEvent(READ_EVENT));
    await repo.markNotificationsRead().catch(() => undefined);
  }, [repo]);

  const respond = useCallback(
    async (id: string, accept: boolean) => {
      const mark = (actionable: boolean) =>
        setItems((prev) =>
          prev?.map((n) => (n.id === id ? { ...n, actionable, read: !actionable } : n)) ?? prev,
        );
      const invite = items?.find((n) => n.id === id);
      mark(false);
      let answer: "ok" | "gone";
      try {
        answer = await repo.respondToInvite(id, accept);
      } catch {
        // la pregunta sigue sin contestar: vuelve a estar delante
        mark(true);
        toast.show("No se ha enviado tu respuesta. Inténtalo otra vez.", { tone: "error" });
        return;
      }
      load();
      const rack = invite?.listTitle ? `«${invite.listTitle}»` : "el rack";
      if (!accept) return toast.show("Invitación rechazada");
      if (answer === "gone")
        return toast.show(`${invite?.actor.displayName ?? "Quien te invitó"} ha retirado la invitación`);
      // ya es uno de tus racks: la biblioteca se relee con él
      window.dispatchEvent(new CustomEvent(LIBRARY_EVENT));
      const listId = invite?.listId;
      toast.show(`Ya puedes editar ${rack}`, {
        action: listId
          ? { label: "Abrir", onClick: () => leaveLayers(() => router.push(editRackHref(listId))) }
          : undefined,
      });
    },
    [repo, load, toast, items, router],
  );

  return {
    items,
    loading: items === null,
    unread: (items ?? []).filter((n) => !n.read).length,
    pending: (items ?? []).filter((n) => n.actionable).length,
    markRead,
    respond,
    reload: load,
  };
}

/**
 * Just the number, for the tab bar.
 *
 * Separate so the bar — mounted on every screen — never pulls the whole list.
 * It polls nothing: the count refreshes when the app regains focus, which is
 * when a change could plausibly have happened while you were away.
 */
export function useUnreadCount() {
  const repo = useRepository();
  const [n, setN] = useState(0);
  // Sin sesión los avisos son los sembrados de ejemplo («Teo te sigue»…):
  // un punto rojo por cosas que no le han pasado a nadie es una mentira, y
  // Actividad no los enseña. El visitante no tiene avisos.
  const visitor = useIsVisitor();

  useEffect(() => {
    if (visitor) {
      setN(0);
      return;
    }
    let alive = true;
    // una lectura que salió antes de marcarlos como leídos volvería a encender el punto
    let round = 0;
    const read = () => {
      const mine = ++round;
      repo
        .notifications()
        .then((all) => alive && mine === round && setN(all.filter((x) => !x.read).length))
        .catch(() => {});
    };
    read();
    const clear = () => {
      round++;
      setN(0);
    };
    window.addEventListener("focus", read);
    window.addEventListener(READ_EVENT, clear);
    return () => {
      alive = false;
      window.removeEventListener(READ_EVENT, clear);
      window.removeEventListener("focus", read);
    };
  }, [repo, visitor]);

  return visitor ? 0 : n;
}
