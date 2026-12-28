"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import PersonRow from "@/components/community/PersonRow";
import Button from "@/components/ui/Button";
import Sheet from "@/components/ui/Sheet";
import Skeleton, { SkeletonLine } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/Toast";
import { useDevice } from "@/hooks/useDevice";
import { useSocial } from "@/hooks/useSocial";
import type { LibraryRepository, RecommendationTarget } from "@/lib/data/types";
import { canShareNatively, copy as copyText, publicUrl, share as shareNative } from "@/lib/platform";

const why = (what: string) =>
  navigator.onLine ? `${what} Inténtalo otra vez.` : `${what} Parece que no hay conexión.`;

/**
 * Compartir tu lista de deseos: dar el enlace y quitarlo.
 *
 * Pulsar «Compartir» ya es decidirlo: al abrirse pide el enlace, que se crea si
 * no lo había, y la hoja tiene desde el principio su forma final. Montada y
 * cerrada no pide nada.
 *
 * La lista sigue siendo privada; solo se ve con el enlace. Se enseña donde
 * `features().wishSharing` lo permita, y vale igual para el teléfono: es una
 * hoja y sus datos los pide ella.
 */
export default function ShareWishes({
  open,
  onClose,
  count,
}: {
  open: boolean;
  onClose: () => void;
  /** cuántos deseos hay: vacía también se comparte, y se dice */
  count: number;
}) {
  const { repo } = useSocial();
  const toast = useToast();
  const { isPhone, isTablet } = useDevice();
  /** `null`, todavía no ha llegado */
  const [link, setLink] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [busy, setBusy] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** no se ha dejado copiar: el enlace queda seleccionado para hacerlo a mano */
  const [byHand, setByHand] = useState(false);
  const shown = useRef<HTMLSpanElement>(null);

  /* una sola petición a la vez, aunque se cierre y se abra mientras llega */
  const asking = useRef<Promise<string> | null>(null);
  const ask = useCallback(() => {
    asking.current ??= repo.shareWishes().finally(() => {
      asking.current = null;
    });
    return asking.current;
  }, [repo]);

  // antes de pintar: el enlace que se quitó la última vez no llega a verse
  const stopped = useRef(false);
  useLayoutEffect(() => {
    if (!open) return;
    if (stopped.current) setLink(null);
    stopped.current = false;
    setFailed(false);
    setStopping(false);
    setError(null);
    setByHand(false);
  }, [open, tries]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    ask().then(
      (l) => alive && setLink(l),
      () => {
        if (!alive) return;
        setLink(null);
        setFailed(true);
      },
    );
    return () => {
      alive = false;
    };
  }, [open, ask, tries]);

  const stop = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await repo.stopSharingWishes();
      stopped.current = true;
      onClose();
      toast.show("Ya no se comparte: el enlace no se abre");
    } catch {
      setError(why("No se ha podido quitar el enlace."));
    } finally {
      setBusy(false);
    }
  };

  // en un ordenador lo que se quiere es el enlace, no la hoja del sistema
  const native = open && (isPhone || isTablet) && canShareNatively();
  const url = link ? publicUrl(link) : "";
  const give = async () => {
    if (native) {
      const r = await shareNative({ title: "Mi lista de deseos", url });
      if (r === "copied") toast.show("Enlace copiado");
      if (r === "failed") toast.show("No se ha podido compartir", { tone: "error" });
      return;
    }
    const ok = await copyText(url);
    if (ok && byHand) document.getSelection()?.removeAllRanges();
    setByHand(!ok);
    if (ok) toast.show("Enlace copiado");
    else if (shown.current) document.getSelection()?.selectAllChildren(shown.current);
  };

  return (
    <Sheet open={open} onClose={onClose} title="Compartir tus deseos" size="auto" width={400}>
      <div className="scroll-y min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-4">
        {/* el mismo hueco para el enlace, su espera y su fallo: nada se mueve */}
        <div
          aria-busy={!link && !failed}
          className="flex items-center gap-2 rounded-full bg-fill-subtle py-1.5 pl-4 pr-1.5"
        >
          {failed ? (
            <p role="alert" className="min-w-0 flex-1 truncate text-sub text-content-secondary">
              {navigator.onLine ? "No se ha podido crear el enlace" : "Parece que no hay conexión"}
            </p>
          ) : link ? (
            <span
              ref={shown}
              title={url}
              // se ve sin https://, pero al copiarlo a mano va entero
              onCopy={(e) => {
                e.clipboardData.setData("text/plain", url);
                e.preventDefault();
              }}
              className="min-w-0 flex-1 cursor-text select-all truncate text-sub text-content-secondary"
            >
              {url.replace(/^https?:\/\//, "")}
            </span>
          ) : (
            <SkeletonLine w="62%" className="min-w-0 flex-1 text-sub" />
          )}
          {failed ? (
            <Button size="sm" onClick={() => setTries((n) => n + 1)}>
              Reintentar
            </Button>
          ) : (
            <Button variant="primary" size="sm" disabled={!link} onClick={() => void give()}>
              {native ? "Compartir" : "Copiar"}
            </Button>
          )}
        </div>
        <p aria-live="polite" className="mt-3 text-caption text-content-muted">
          {byHand
            ? "No se ha copiado solo. Ya está seleccionado: cópialo tú."
            : count === 0
              ? "Todavía no tienes deseos: lo que añadas irá saliendo ahí."
              : "Lo ve quien tenga el enlace, sin necesidad de cuenta."}
        </p>

        <SendTo repo={repo} open={open} ready={Boolean(link)} again={tries} />

        {stopping ? (
          <div className="mt-5 rounded-md bg-fill-subtle p-4">
            <p className="text-sub text-content-secondary">
              El enlace dejará de abrirse. Si vuelves a compartirla, será otro distinto.
            </p>
            {error && <Failure>{error}</Failure>}
            <div className="mt-3 flex justify-end gap-2">
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => setStopping(false)}>
                Cancelar
              </Button>
              <Button
                size="sm"
                variant="danger"
                loading={busy}
                onClick={() => void stop()}
              >
                Dejar de compartir
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-5 flex items-center justify-between">
            <a
              href={link ?? undefined}
              aria-disabled={!link}
              target="_blank"
              rel="noreferrer"
              className="hit text-sub text-content-secondary transition hover:text-paper aria-disabled:pointer-events-none aria-disabled:opacity-40"
            >
              Ver cómo queda
            </a>
            <button
              onClick={() => setStopping(true)}
              disabled={!link}
              className="hit text-sub text-content-muted transition hover:text-paper disabled:pointer-events-none disabled:opacity-40"
            >
              Dejar de compartir
            </button>
          </div>
        )}
      </div>
    </Sheet>
  );
}

function Failure({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="mt-3 text-sub text-danger">
      {children}
    </p>
  );
}

/** cuántas personas manda el servidor de una vez, y desde cuántas se filtra */
const PAGE = 60;
const MANY = 6;
/** las filas que caben sin desplazar, y dónde se apunta cuántas hubo */
const FIT = 4;
const SEEN = "rackr.wishPeople";
const seen = () => {
  try {
    return Number(localStorage.getItem(SEEN) ?? 2);
  } catch {
    return 2;
  }
};
const keep = (n: number) => {
  try {
    localStorage.setItem(SEEN, String(n));
  } catch {
    /* sin sitio donde apuntarlo, el hueco de siempre */
  }
};

/** A quien te sigue, un toque por persona: le llega un aviso que abre el enlace. */
function SendTo({
  repo,
  open,
  ready,
  again,
}: {
  repo: LibraryRepository;
  open: boolean;
  /** hay enlace: sin él no hay nada que mandar */
  ready: boolean;
  /** cambia al reintentar el enlace, y esto se pide otra vez con él */
  again: number;
}) {
  const [people, setPeople] = useState<RecommendationTarget[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [filter, setFilter] = useState("");
  const [sending, setSending] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const asked = filter.trim();
  const full = useRef(false);
  // el hueco, de lo que ocupó la última vez: al llegar la gente nada se mueve
  const [rows] = useState(seen);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setFailed(false);
    repo.wishTargets().then(
      (all) => {
        if (!alive) return;
        full.current = all.length >= PAGE;
        setPeople(all);
        keep(Math.min(all.length, FIT));
      },
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [open, repo, tries, again]);

  // con más gente de la que cabe en una respuesta, lo escrito se le pregunta al servidor
  useEffect(() => {
    if (!asked || !full.current) return;
    let alive = true;
    const t = setTimeout(() => {
      repo
        .wishTargets(asked)
        .then((found) => {
          if (alive) setPeople((now) => [...(now ?? []), ...found.filter((p) => !now?.some((x) => x.id === p.id))]);
        })
        .catch(() => {});
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [asked, repo]);

  const send = async (p: RecommendationTarget) => {
    if (sending) return;
    setSending(p.id);
    const r = await repo
      .sendWishes(p.id)
      .catch(() => ({ ok: false as const, error: why("No se ha enviado.") }));
    setSending(null);
    setErrors(({ [p.id]: _, ...rest }) => (r.ok ? rest : { ...rest, [p.id]: r.error }));
    if (r.ok) setPeople((now) => now?.map((x) => (x.id === p.id ? { ...x, already: true } : x)) ?? now);
  };

  // sin nadie a quien mandársela, el enlace ya es la respuesta
  if (people ? people.length === 0 : rows === 0) return null;

  const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const shown = (people ?? []).filter((p) => norm(`${p.displayName} ${p.username}`).includes(norm(asked)));

  return (
    <section className="mt-6">
      <div className="flex h-8 items-center justify-between gap-3">
        <h3 className="label text-content-muted">Enviar en Rackr</h3>
        {(people?.length ?? 0) > MANY && (
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filtrar"
            aria-label="Filtrar a quien te sigue"
            className="h-8 w-28 rounded-full bg-fill-subtle px-3 text-caption text-paper outline-none placeholder:text-content-faint"
          />
        )}
      </div>
      {failed ? (
        <div className="mt-1 flex items-center justify-between gap-4">
          <p role="alert" className="text-sub text-content-secondary">
            No se ha podido cargar a tu gente
          </p>
          {/* sin enlace, el «Reintentar» de arriba lo pide todo */}
          {ready && (
            <Button size="sm" variant="ghost" onClick={() => setTries((n) => n + 1)}>
              Reintentar
            </Button>
          )}
        </div>
      ) : people === null ? (
        <ul aria-hidden className="max-h-[248px] overflow-hidden">
          {Array.from({ length: rows }, (_, i) => (
            // lo que mide PersonRow `compact`
            <li key={i} className="flex items-center gap-3 py-2.5">
              <Skeleton className="h-[30px] w-[30px] shrink-0" radius={999} />
              <span className="min-w-0 flex-1">
                <SkeletonLine w={i % 2 ? "44%" : "56%"} className="text-body" />
                <SkeletonLine w="30%" className="mt-0.5 text-sub" />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="scroll-y -mx-1 max-h-[248px] overflow-y-auto px-1">
          {shown.map((p) => (
            <li key={p.id}>
              <PersonRow
                profile={p}
                compact
                subtitle={errors[p.id] && <span className="text-danger">{errors[p.id]}</span>}
                trailing={
                  p.already ? (
                    <span className="px-3 text-sub text-content-muted">Enviada</span>
                  ) : (
                    <Button
                      size="sm"
                      loading={sending === p.id}
                      disabled={!ready}
                      aria-label={`Enviar a ${p.displayName}`}
                      onClick={() => void send(p)}
                    >
                      Enviar
                    </Button>
                  )
                }
              />
            </li>
          ))}
          {shown.length === 0 && <li className="py-4 text-sub text-content-muted">Nadie con ese nombre</li>}
        </ul>
      )}
    </section>
  );
}
