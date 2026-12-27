"use client";

import { useEffect, useRef, useState } from "react";
import Segmented from "@/components/ui/Segmented";
import { useToast } from "@/components/ui/Toast";
import { usePush } from "@/hooks/usePush";
import { useSocial } from "@/hooks/useSocial";
import type { List } from "@/lib/data/types";

const FAILED = "No se ha guardado. Inténtalo otra vez.";

/**
 * Quién ve qué y de qué se te avisa: lo que se deja sin mirar hasta que un día
 * sorprende. Cada pregunta viene contestada como está y se guarda al tocarla.
 */
export default function ChoiceStep({ onShelf }: { /** la colección se ve, o no: el dibujo lo cuenta */ onShelf: (open: boolean) => void }) {
  const { repo, features } = useSocial();
  const toast = useToast();
  const push = usePush();
  const [lists, setLists] = useState<List[] | null>(null);
  const [accepts, setAccepts] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    repo.listLists().then(
      (l) => alive && setLists(l),
      () => {},
    );
    if (features?.recommendations)
      repo.acceptsRecommendations().then(
        (v) => alive && setAccepts(v),
        () => {},
      );
    return () => {
      alive = false;
    };
  }, [repo, features]);

  const seen = lists?.find((l) => l.kind === "collection" && !l.sharedBy)?.visibility === "public";
  const tell = useRef(onShelf);
  useEffect(() => {
    tell.current = onShelf;
  });
  useEffect(() => {
    if (lists) tell.current(seen);
  }, [lists, seen]);

  const shelf = (kind: List["kind"]) => lists?.find((l) => l.kind === kind && !l.sharedBy);
  const isOpen = (kind: List["kind"]) => {
    const l = shelf(kind);
    return l ? l.visibility === "public" : null;
  };
  const flipShelf = async (kind: List["kind"]) => {
    const l = shelf(kind);
    if (!l || !lists) return;
    const visibility = l.visibility === "public" ? "private" : "public";
    const put = (v: List["visibility"]) =>
      setLists((all) => all && all.map((x) => (x.id === l.id ? { ...x, visibility: v } : x)));
    put(visibility);
    try {
      await repo.setListVisibility(l.id, visibility);
    } catch {
      put(l.visibility);
      toast.show(FAILED, { tone: "error" });
    }
  };
  const flipAccepts = async () => {
    if (accepts === null) return;
    setAccepts(!accepts);
    try {
      await repo.setAcceptsRecommendations(!accepts);
    } catch {
      setAccepts(accepts);
      toast.show(FAILED, { tone: "error" });
    }
  };

  return (
    <div className="flex flex-col items-center gap-9">
      <Question
        label="Tu colección"
        yes="La ven todos"
        no="Solo yo"
        on={isOpen("collection")}
        onFlip={() => void flipShelf("collection")}
      />
      <Question
        label="Tu lista de deseos"
        yes="La ven todos"
        no="Solo yo"
        on={isOpen("wishlist")}
        onFlip={() => void flipShelf("wishlist")}
      />
      {features?.recommendations && (
        <Question
          label="Recomendaciones de quien sigues"
          yes="Sí"
          no="No"
          on={accepts}
          onFlip={() => void flipAccepts()}
        />
      )}
      {(push.state === "on" || push.state === "off") && (
        <Question
          label="Notificaciones"
          yes="Sí"
          no="No"
          on={push.state === "on"}
          busy={push.busy}
          onFlip={() => void (push.state === "on" ? push.turnOff() : push.turnOn())}
        />
      )}
    </div>
  );
}

function Question({
  label,
  yes,
  no,
  on,
  busy = false,
  onFlip,
}: {
  label: string;
  yes: string;
  no: string;
  /** null: aún no se sabe */
  on: boolean | null;
  busy?: boolean;
  onFlip: () => void;
}) {
  return (
    <section
      aria-label={label}
      className={`flex flex-col items-center gap-3 transition-opacity ${on === null || busy ? "pointer-events-none opacity-50" : ""}`}
    >
      <h3 className="max-w-[26ch] text-balance text-body text-content-secondary">{label}</h3>
      <Segmented
        value={on === null ? "" : on ? "yes" : "no"}
        onChange={(v) => {
          if ((v === "yes") !== on) onFlip();
        }}
        segments={[
          { value: "yes", label: yes },
          { value: "no", label: no },
        ]}
      />
    </section>
  );
}
