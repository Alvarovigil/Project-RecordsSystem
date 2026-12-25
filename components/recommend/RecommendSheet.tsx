"use client";

import { useEffect, useState } from "react";
import Sheet from "@/components/ui/Sheet";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import RetryImg from "@/components/ui/RetryImg";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { useToast, ToastIcon } from "@/components/ui/Toast";
import PersonRow from "@/components/community/PersonRow";
import { copy as copyText } from "@/lib/platform";
import { useSocial } from "@/hooks/useSocial";
import { failureText, namesShort, PEOPLE_MAX, type RecommendThing, type SendFailure } from "@/lib/recommend-text";
import { RECOMMENDATION_NOTE_MAX as NOTE_MAX, type RecommendationTarget } from "@/lib/data/types";

/**
 * Lo que se estaba escribiendo, por disco o rack.
 *
 * Fuera del componente a propósito: cerrar la hoja sin querer (un arrastre, el
 * gesto de atrás) no puede costar una nota escrita con el pulgar.
 */
const drafts = new Map<string, { note: string; to: string[] }>();

/** cuántas personas manda el servidor de una vez */
const PAGE = 60;

/**
 * Recomendar un disco o un rack a gente que te sigue.
 *
 * Solo a quien te sigue: es quien ya ha dicho que le interesa lo que tienes, y
 * es lo que separa recomendar de escribir a desconocidos. De una a cinco
 * personas, con una nota corta o sin ella.
 */
export default function RecommendSheet({
  open,
  onClose,
  onSent,
  thing,
  link,
}: {
  open: boolean;
  onClose: () => void;
  /** ha llegado a todos: para cerrar también lo de debajo */
  onSent?: () => void;
  thing: RecommendThing;
  link: string;
}) {
  const { repo } = useSocial();
  const toast = useToast();
  const [people, setPeople] = useState<RecommendationTarget[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [looking, setLooking] = useState(false);

  const key = "releaseId" in thing.subject ? `d:${thing.subject.releaseId}` : `r:${thing.subject.listId}`;

  useEffect(() => {
    if (!open) return;
    const kept = drafts.get(key);
    setNote(kept?.note ?? "");
    setChosen(kept?.to ?? []);
    setError(null);
    setFilter("");
  }, [open, key]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setFailed(false);
    setPeople(null);
    repo
      .recommendationTargets(thing.subject)
      .then((all) => {
        if (!alive) return;
        setPeople(all);
        // alguien de lo guardado puede haber dejado de seguirte
        setChosen((prev) => prev.filter((id) => all.some((p) => p.id === id && !p.already)));
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
    // `key` es `thing`: quien abre la hoja pasa un objeto nuevo en cada render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, open, key, tries]);

  /* El servidor manda los primeros 60. Con más gente, lo que se escribe se le
     pregunta también a él, y lo que venga se suma: a quien ya has elegido no
     se le quita de la lista. */
  const many = (people?.length ?? 0) >= PAGE;
  const asked = filter.trim();
  useEffect(() => {
    if (!open || !many || !asked) return setLooking(false);
    let alive = true;
    setLooking(true);
    const t = setTimeout(() => {
      repo
        .recommendationTargets(thing.subject, asked)
        .then((found) => {
          if (!alive) return;
          setPeople((prev) => [...(prev ?? []), ...found.filter((p) => !prev?.some((x) => x.id === p.id))]);
        })
        .catch(() => {})
        .finally(() => alive && setLooking(false));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, open, key, many, asked]);

  const remember = (next: { note?: string; to?: string[] }) =>
    drafts.set(key, { note: next.note ?? note, to: next.to ?? chosen });

  const toggle = (id: string) => {
    const next = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id].slice(0, PEOPLE_MAX);
    setChosen(next);
    remember({ to: next });
    setError(null);
  };

  const copyLink = async () => {
    toast.show((await copyText(link)) ? "Enlace copiado" : "No hemos podido copiar el enlace");
  };

  const submit = async () => {
    if (busy || chosen.length === 0) return;
    setBusy(true);
    setError(null);
    const sent: RecommendationTarget[] = [];
    const failed: (SendFailure & { id: string; retry?: boolean })[] = [];
    try {
      // un disco abierto desde el buscador puede no estar en Rackr todavía
      if (thing.record) {
        try {
          await repo.upsertRelease(thing.record);
        } catch {
          setError("No se ha enviado. Inténtalo otra vez.");
          return;
        }
      }
      // de uno en uno: si a mitad se cae la red, se sabe a quién le llegó
      for (const person of (people ?? []).filter((p) => chosen.includes(p.id))) {
        try {
          const r = await repo.recommend(person.id, thing.subject, note.trim());
          if (r.ok) sent.push(person);
          else failed.push({ id: person.id, person, error: r.error });
        } catch {
          failed.push({ id: person.id, person, error: "Inténtalo otra vez.", retry: true });
        }
      }
      // a quien ya le ha llegado no se le puede mandar dos veces
      setPeople((prev) => prev?.map((p) => (sent.some((x) => x.id === p.id) ? { ...p, already: true } : p)) ?? prev);
      const why = failureText(sent, failed);
      if (!why) {
        drafts.delete(key);
        toast.show(`Enviado a ${namesShort(sent)}`, { media: { icon: ToastIcon.person } });
        onClose();
        onSent?.();
        return;
      }
      // solo sigue marcado quien se puede reintentar: a quien ha dicho que no, no
      const left = failed.filter((f) => f.retry).map((f) => f.id);
      setChosen(left);
      remember({ to: left });
      setError(why);
    } finally {
      setBusy(false);
    }
  };

  const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const q = norm(filter.trim());
  const shown = (people ?? []).filter((p) => !q || norm(`${p.displayName} ${p.username}`).includes(q));
  const full = chosen.length >= PEOPLE_MAX;
  const nobody = people !== null && people.length === 0;

  return (
    <Sheet open={open} onClose={onClose} title="A alguien de Rackr" size="full" width={460}>
      <div className="scroll-y flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="flex items-center gap-3 px-5 py-4">
          <RetryImg src={thing.cover} alt="" className="h-14 w-14 shrink-0 rounded-[3px] object-cover" />
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-body text-paper">{thing.title}</span>
            <span className="block truncate text-sub text-content-muted">{thing.subtitle}</span>
          </span>
        </div>

        {failed ? (
          <div className="px-5 pb-8">
            <EmptyState
              compact
              title="No hemos podido cargar a tu gente"
              body="Puede ser la conexión. También puedes mandar el enlace por donde quieras."
              action={{ label: "Reintentar", onClick: () => setTries((n) => n + 1) }}
              secondary={{ label: "Copiar enlace", onClick: () => void copyLink() }}
            />
          </div>
        ) : nobody ? (
          <div className="px-5 pb-8">
            <EmptyState
              compact
              title="Aún no puedes enviárselo a nadie"
              body="Solo a quien te sigue y acepta recomendaciones. Mientras tanto, manda el enlace."
              action={{ label: "Copiar enlace", onClick: () => void copyLink() }}
            />
          </div>
        ) : (
          <>
            <div className="border-y border-line px-5 py-3.5">
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="recommend-note" className="label text-content-muted">
                  Nota (opcional)
                </label>
                <span
                  className="text-caption text-content-faint"
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {note.length} / {NOTE_MAX}
                </span>
              </div>
              <textarea
                id="recommend-note"
                value={note}
                maxLength={NOTE_MAX}
                rows={2}
                onChange={(e) => {
                  setNote(e.target.value);
                  remember({ note: e.target.value });
                }}
                placeholder="Por qué se lo recomiendas"
                className="mt-2 w-full resize-none rounded-control border border-line-strong bg-transparent px-3 py-2.5 text-body text-paper outline-none placeholder:text-content-faint focus:border-line-focus"
              />
            </div>

            <div className="flex items-center justify-between gap-3 px-5 pb-1 pt-3.5">
              <h3 id="recommend-who" className="label text-content-muted">
                {full ? `${PEOPLE_MAX} como máximo` : "Quien te sigue"}
              </h3>
              {(people?.length ?? 0) > 8 && (
                <input
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Filtrar"
                  aria-label="Filtrar a quien te sigue"
                  className="h-11 w-36 rounded-full bg-fill-subtle px-3 text-caption text-paper outline-none placeholder:text-content-faint"
                />
              )}
            </div>

            {people === null ? (
              <div className="px-5 py-2">
                <SkeletonRows n={5} />
              </div>
            ) : (
              <ul role="group" aria-labelledby="recommend-who" className="px-5 pb-4">
                {shown.map((p) => {
                  const on = chosen.includes(p.id);
                  return (
                    <li key={p.id}>
                      <PersonRow
                        profile={p}
                        subtitle={p.already ? "Ya se lo has recomendado" : undefined}
                        pick={{ selected: on, disabled: busy || p.already || (full && !on), onToggle: () => toggle(p.id) }}
                      />
                    </li>
                  );
                })}
                {shown.length === 0 && (
                  <li className="py-6 text-center text-sub text-content-muted">{looking ? "Buscando…" : "Nadie con ese nombre."}</li>
                )}
              </ul>
            )}

            <div className="sticky bottom-0 mt-auto border-t border-line bg-surface-raised/95 px-5 pb-3 pt-3 backdrop-blur-md">
              {error && (
                <p role="alert" className="pb-3 text-sub text-danger">
                  {error}
                </p>
              )}
              <Button
                variant="primary"
                size="lg"
                block
                loading={busy}
                disabled={chosen.length === 0}
                onClick={() => void submit()}
              >
                {chosen.length === 0
                  ? "Elige a quién"
                  : `Enviar a ${chosen.length} ${chosen.length === 1 ? "persona" : "personas"}`}
              </Button>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
