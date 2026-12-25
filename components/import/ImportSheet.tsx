"use client";

import { useRef, useState } from "react";
import Sheet from "@/components/ui/Sheet";
import Button from "@/components/ui/Button";
import Confirm from "@/components/ui/Confirm";
import Segmented from "@/components/ui/Segmented";
import { useRouter } from "next/navigation";
import { leaveLayers } from "@/hooks/useBackToClose";
import { useImport } from "@/hooks/useImport";
import { readCollectionFile, type CollectionFile } from "@/lib/import-csv";
import { runImport, stopImport, undoImport } from "@/lib/import-runner";
import { doneText, incoming, previewRows, startLabel, timeText, undoneText } from "@/lib/import-text";
import type { ImportPreview, ImportStatus, ImportTarget } from "@/lib/data/types";

type Read = Extract<CollectionFile, { ok: true }>;

/**
 * Traer los discos que ya tienes apuntados en otra web, con su archivo.
 *
 * No se dice cuál: en la interfaz no se nombra a nadie de fuera. Se dice qué
 * buscar («Exportar», en tu colección) y si el archivo no vale, se avisa.
 *
 * Nada entra sin haberlo visto antes: cuántos van a entrar, cuántos ya están,
 * cuántos no son vinilo y cuánto va a tardar. Cerrar la hoja no lo para, y lo
 * que ha entrado se puede deshacer de una vez.
 */
export default function ImportSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { repo, status, trouble, halted, why } = useImport();
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [file, setFile] = useState<Read | null>(null);
  const [target, setTarget] = useState<ImportTarget>("collection");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  /** terminada y ya leída: se empieza otra */
  const [again, setAgain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<"undo" | "stop" | null>(null);
  const [undone, setUndone] = useState<string | null>(null);

  const running = status?.state === "running";
  const finished = status?.state === "done" && !again && !preview;
  const step = undone ? "undone" : running ? "running" : finished ? "done" : preview ? "preview" : "file";

  const guard = async (what: () => Promise<void>, fallback: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await what();
    } catch (e) {
      // los de Backend vienen escritos para enseñarse; los del navegador, no
      setError(e instanceof Error && !(e instanceof TypeError) && e.message ? e.message : fallback);
    } finally {
      setBusy(false);
    }
  };

  const take = (chosen: File) =>
    guard(async () => {
      setName(chosen.name);
      setFile(null);
      const read = await readCollectionFile(chosen);
      if (!read.ok) return setError(read.error);
      setFile(read);
      setTarget(read.target ?? "collection");
      // si el archivo dice lo que es, no se pregunta
      if (read.target) setPreview(await repo.previewImport(read.target, read.ids));
    }, "No hemos podido leer el archivo. Inténtalo otra vez.");

  const look = () =>
    guard(async () => {
      if (file) setPreview(await repo.previewImport(target, file.ids));
    }, "No hemos podido mirar qué va a entrar. Inténtalo otra vez.");

  const start = () =>
    guard(async () => {
      if (!file) return;
      let s: ImportStatus;
      try {
        s = await repo.startImport(target, file.ids);
      } catch (e) {
        // puede haber una en marcha (otra pestaña, o empezó y no llegó la respuesta): se enseña esa
        const last = await repo.lastImport().catch(() => null);
        if (last?.state !== "running") throw e;
        s = last;
      }
      setPreview(null);
      setFile(null);
      setName("");
      setAgain(false);
      void runImport(repo, s);
    }, "No ha empezado. Inténtalo otra vez.");

  const reset = () => {
    setPreview(null);
    setFile(null);
    setName("");
    setError(null);
    setUndone(null);
    setAgain(true);
  };

  const close = () => {
    onClose();
    setError(null);
    if (undone) reset();
  };

  const see = () => {
    onClose();
    leaveLayers(() => router.push(status?.target === "wishlist" ? "/coleccion?lista=deseos" : "/coleccion"));
  };

  return (
    <>
      <Sheet open={open} onClose={close} title="Traer discos" size="tall" width={460}>
        <div className="scroll-y flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pb-6 pt-5">
          {step === "file" && (
            <>
              <p className="text-sub text-content-secondary">
                Si ya llevas tu colección en otra web de discos, no hace falta meterla disco a disco. Descarga allí su
                archivo y te enseñamos qué va a entrar antes de guardar nada.
              </p>
              <ol className="mt-5 space-y-2.5 text-sub text-content-muted">
                {[
                  "Entra en esa web desde un navegador y busca «Exportar», en tu colección.",
                  "Pide el archivo CSV. Puede tardar unos minutos en estar listo.",
                  "Descárgalo y elígelo aquí.",
                ].map((t, i) => (
                  <li key={t} className="flex gap-3">
                    <span className="w-3 shrink-0 text-content-faint" style={{ fontVariantNumeric: "tabular-nums" }}>
                      {i + 1}
                    </span>
                    <span>{t}</span>
                  </li>
                ))}
              </ol>

              <input
                ref={picker}
                type="file"
                accept=".csv,text/csv,text/comma-separated-values,application/vnd.ms-excel"
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void take(f);
                }}
              />

              {file && !file.target && (
                <div className="mt-6">
                  <p className="text-body text-paper">
                    {name}: {file.ids.length.toLocaleString("es-ES")} {file.ids.length === 1 ? "disco" : "discos"}
                  </p>
                  <p className="mb-3 mt-1 text-sub text-content-muted">¿Qué son estos discos?</p>
                  <Segmented
                    segments={[
                      { value: "collection", label: "Los tengo" },
                      { value: "wishlist", label: "Los quiero" },
                    ]}
                    value={target}
                    onChange={setTarget}
                  />
                </div>
              )}

              <Foot error={error}>
                {file ? (
                  <>
                    <Button variant="primary" size="lg" block loading={busy} onClick={() => void look()}>
                      Ver qué va a entrar
                    </Button>
                    <Button variant="ghost" size="lg" block disabled={busy} onClick={() => picker.current?.click()}>
                      Elegir otro archivo
                    </Button>
                  </>
                ) : (
                  <Button variant="primary" size="lg" block loading={busy} onClick={() => picker.current?.click()}>
                    Elegir archivo
                  </Button>
                )}
                <p className="pt-1 text-center text-caption text-content-muted">
                  Del archivo solo sale qué discos son. Notas y precios se quedan en él.
                </p>
              </Foot>
            </>
          )}

          {step === "preview" && preview && file && (
            <>
              <p className="truncate text-sub text-content-muted">{name}</p>
              <dl className="mt-4 rounded-lg bg-fill-subtle px-4">
                {previewRows(preview, target, file).map((r, i) => (
                  <div
                    key={r.label}
                    className="flex items-baseline justify-between gap-4 border-b border-line py-3 last:border-b-0"
                  >
                    <dt className={`text-body ${i === 0 ? "text-paper" : "text-content-muted"}`}>{r.label}</dt>
                    <dd
                      className={i === 0 ? "text-heading text-paper" : "text-body text-content-muted"}
                      style={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {r.n.toLocaleString("es-ES")}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 text-sub text-content-secondary">
                {incoming(preview) > 0
                  ? `${target === "collection" ? "Entran en tu colección." : "Entran en tus deseos."} ${timeText(preview.minutes)} Después podrás deshacerlo.`
                  : "No hay nada nuevo que traer."}
              </p>
              {preview.makesWishlistPrivate && incoming(preview) > 0 && (
                <p className="mt-3 text-sub text-content-secondary">
                  Ahora tus deseos los ve todo el mundo. Al traerlos pasarán a ser privados; puedes volver a enseñarlos
                  cuando quieras.
                </p>
              )}
              <Foot error={error}>
                {incoming(preview) > 0 && (
                  <Button variant="primary" size="lg" block loading={busy} onClick={() => void start()}>
                    {startLabel(preview)}
                  </Button>
                )}
                <Button variant="ghost" size="lg" block disabled={busy} onClick={reset}>
                  Elegir otro archivo
                </Button>
              </Foot>
            </>
          )}

          {step === "running" && status && (
            <>
              <Running status={status} trouble={trouble} halted={halted} why={why} />
              <Foot error={error}>
                {halted ? (
                  <Button variant="primary" size="lg" block onClick={() => void runImport(repo, status)}>
                    Seguir
                  </Button>
                ) : (
                  <Button variant="secondary" size="lg" block onClick={close}>
                    Seguir por Rackr
                  </Button>
                )}
                <Button variant="ghost" size="lg" block loading={busy} onClick={() => setAsking("stop")}>
                  Parar
                </Button>
              </Foot>
            </>
          )}

          {step === "done" && status && (
            <>
              <Result title={status.pending > 0 ? "Parada" : "Ya está"} body={doneText(status)} />
              <Foot error={error}>
                <Button variant="primary" size="lg" block onClick={see}>
                  {status.target === "wishlist" ? "Ver mis deseos" : "Ver mi colección"}
                </Button>
                <Button variant="ghost" size="lg" block disabled={busy} onClick={reset}>
                  Traer otro archivo
                </Button>
                {status.added > 0 && (
                  <Button variant="ghost" size="lg" block loading={busy} onClick={() => setAsking("undo")}>
                    Deshacer
                  </Button>
                )}
              </Foot>
            </>
          )}

          {step === "undone" && (
            <>
              <Result title="Deshecho" body={undone!} />
              <Foot error={null}>
                <Button variant="secondary" size="lg" block onClick={close}>
                  Cerrar
                </Button>
              </Foot>
            </>
          )}
        </div>
      </Sheet>

      <Confirm
        open={asking === "undo"}
        onClose={() => setAsking(null)}
        title="¿Quitar lo que has traído?"
        body="Salen los discos que entraron con este archivo. Se quedan los que ya tenías y los que hayas usado desde entonces."
        confirmLabel="Quitarlos"
        onConfirm={() =>
          status &&
          void guard(async () => {
            const result = await undoImport(repo, status.id);
            // los deseos que se hicieron privados al traerlos no vuelven a ser públicos solos
            const hidden =
              status.target === "wishlist" &&
              (await repo.listLists().catch(() => [])).some((l) => l.kind === "wishlist" && l.visibility === "private");
            setUndone(undoneText(result, hidden));
          }, "No se ha podido deshacer. Inténtalo otra vez.")
        }
      />
      <Confirm
        open={asking === "stop"}
        onClose={() => setAsking(null)}
        title="¿Parar aquí?"
        body="Los discos que ya han entrado se quedan. Para traer el resto tendrás que elegir el archivo otra vez."
        confirmLabel="Parar"
        onConfirm={() =>
          status &&
          void guard(() => stopImport(repo, status.id), "No se ha podido parar. Inténtalo otra vez.")
        }
      />
    </>
  );
}

function Result({ title, body }: { title: string; body: string }) {
  return (
    <div role="status" className="py-10 text-center">
      <p className="text-title font-medium text-paper">{title}</p>
      <p className="mx-auto mt-2 max-w-[34ch] text-body text-content-secondary">{body}</p>
    </div>
  );
}

function Running({
  status,
  trouble,
  halted,
  why,
}: {
  status: ImportStatus;
  trouble: boolean;
  halted: boolean;
  why: string | null;
}) {
  const done = status.total - status.pending;
  const pct = status.total > 0 ? Math.min(100, Math.round((done / status.total) * 100)) : 0;
  return (
    <div className="py-10 text-center">
      <p className="text-title font-medium text-paper" style={{ fontVariantNumeric: "tabular-nums" }}>
        {done.toLocaleString("es-ES")} de {status.total.toLocaleString("es-ES")}
      </p>
      <div
        role="progressbar"
        aria-label="Trayendo tu colección"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="mx-auto mt-5 h-1 w-full max-w-[280px] overflow-hidden rounded-full bg-fill-strong"
      >
        <div
          className="h-full origin-left rounded-full bg-paper transition-transform duration-700 ease-out"
          style={{ transform: `scaleX(${pct / 100})` }}
        />
      </div>
      <p role="status" className="mx-auto mt-5 max-w-[36ch] text-sub text-content-muted">
        {halted
          ? `${why ?? "Se ha parado: no hay respuesta."} Lo que ya ha entrado está guardado.`
          : trouble
            ? "Está tardando en contestar. Seguimos intentándolo."
            : "Puedes cerrar esto y seguir por Rackr. Si sales de la app, se retoma cuando vuelvas a Ajustes."}
      </p>
    </div>
  );
}

function Foot({ error, children }: { error: string | null; children: React.ReactNode }) {
  return (
    <div className="mt-auto space-y-2 pt-7">
      {error && (
        <p role="alert" className="pb-1 text-sub text-danger">
          {error}
        </p>
      )}
      {children}
    </div>
  );
}
