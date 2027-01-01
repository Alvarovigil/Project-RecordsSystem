"use client";

import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import SplitButton from "@/components/ui/SplitButton";
import { useToast, ToastIcon } from "@/components/ui/Toast";
import { useSaves } from "@/hooks/useListFlags";
import { useEntryGate, useIsVisitor } from "@/hooks/useSession";
import { leaveLayers } from "@/hooks/useBackToClose";

/**
 * Keeping a list somebody else made.
 *
 * The decision underneath this button is the one Spotify made about playlists
 * and everyone copied for a reason: a saved list stays **theirs**. It is a
 * reference, not a copy — when they add a record, yours changes too, and you
 * cannot edit it. That is what makes saving cheap: you are not taking on a
 * maintenance job, you are keeping a pointer.
 *
 * The cost is a corner people get stuck in — "I want this list but with my
 * changes". The escape hatch for that is duplicating, which is not offered
 * yet: until the copy is properly resolved, showing the door is worse than
 * not having it.
 */
export default function SaveListButton({
  listId,
  ownerName,
  size = "md",
  tail,
}: {
  listId: string;
  ownerName: string;
  size?: "sm" | "md";
  /** el remate de la pastilla (SplitButton): lo demás que se hace con el rack */
  tail?: React.ReactNode;
}) {
  const router = useRouter();
  const toast = useToast();
  // el mismo estado que lee el contador de guardadas que hay al lado, y que
  // cualquier otra copia de esta lista en pantalla: dos respuestas distintas a
  // "¿la tengo guardada?" en la misma vista es un fallo que se ve
  const saves = useSaves();
  const visitor = useIsVisitor();
  const gate = useEntryGate();
  // sin sesión no hay colección donde guardarla: nunca «Guardado», y el gesto
  // lleva a entrar en vez de escribir en la estantería de ejemplo
  const saved = visitor ? false : saves.ready ? saves.has(listId) : null;

  const toggle = async () => {
    if (gate("guardar este rack")) return;
    const next = !saved;
    try {
      await saves.toggle(listId, next);
      if (next) {
        // dónde ha ido y qué has guardado: sigue siendo suyo, y cambiará
        toast.show(`Guardado. Si ${ownerName.split(" ")[0]} lo cambia, lo verás`, {
          media: { icon: ToastIcon.list },
          // to the list itself, not to the neighbourhood it lives in: "Ver"
          // that drops you in your own shelf and leaves you to find what you
          // just saved is an offer the user has to finish themselves
          action: {
            label: "Ver",
            // la hoja puede estar aún saliendo del historial: que no se la trague
            onClick: () => leaveLayers(() => router.push(`/coleccion?lista=${listId}`)),
          },
        });
      } else {
        toast.undo(
          "Ya no lo guardas",
          () => {
            void saves.toggle(listId, true);
          },
          { media: { icon: ToastIcon.list } },
        );
      }
    } catch {
      // cuál de las dos ha fallado, y nada más: el motivo del servidor puede
      // ser un bloqueo, y eso solo lo sabe quien bloquea
      toast.show(
        next
          ? "No se ha podido guardar. Inténtalo otra vez."
          : "No se ha podido quitar. Inténtalo otra vez.",
        { tone: "error" },
      );
    }
  };

  if (saved === null) return <span aria-hidden style={{ minWidth: 104 }} />;

  if (tail)
    return (
      <SplitButton variant={saved ? "secondary" : "primary"} onClick={toggle} tail={tail}>
        {/* el mismo ancho en los dos estados */}
        <span className="grid">
          <span aria-hidden className="invisible col-start-1 row-start-1">Guardado</span>
          <span className="col-start-1 row-start-1">{saved ? "Guardado" : "Guardar"}</span>
        </span>
      </SplitButton>
    );

  return (
    <Button
      variant={saved ? "secondary" : "primary"}
      size={size}
      onClick={toggle}
      style={{ minWidth: size === "sm" ? 96 : 112 }}
    >
      {saved ? "Guardado" : "Guardar"}
    </Button>
  );
}
