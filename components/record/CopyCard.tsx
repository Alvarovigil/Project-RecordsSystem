"use client";

import { useEffect, useState } from "react";
import Card from "@/components/ui/Card";
import Sheet from "@/components/ui/Sheet";
import Button from "@/components/ui/Button";
import { useRepository } from "@/hooks/useRepository";
import { useToast } from "@/components/ui/Toast";
import { haptic } from "@/lib/platform";
import {
  EMPTY_COPY,
  GRADES,
  GRADE_LABEL,
  GRADE_LABEL_F,
  copySummary,
  formatPrice,
  isEmptyCopy,
  parsePrice,
  type Copy,
  type Grade,
} from "@/lib/copy";

/**
 * «Tu copia»: el ejemplar que tienes en las manos.
 *
 * El disco y la edición los cuenta el catálogo; esto lo cuentas tú. Una nota,
 * el estado del vinilo y de la funda, y lo que pagaste. Es privado, y la
 * tarjeta lo dice, porque es lo primero que alguien se pregunta antes de
 * apuntar un precio.
 *
 * Vacía no es un formulario: es una frase y un botón. El formulario vive en
 * una hoja, y solo se abre cuando se quiere.
 */
export default function CopyCard({
  releaseSlug,
  onChangeEdition,
}: {
  releaseSlug: string;
  /** «¿no es esta edición?»: abre las demás prensadas del álbum */
  onChangeEdition?: () => void;
}) {
  const repo = useRepository();
  const [copy, setCopy] = useState<{ id: string; value: Copy | null } | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    let alive = true;
    repo
      .copyOf(releaseSlug)
      .then((value) => alive && setCopy({ id: releaseSlug, value }))
      .catch(() => alive && setCopy({ id: releaseSlug, value: null }));
    return () => {
      alive = false;
    };
  }, [repo, releaseSlug]);

  // la copia de otro disco no se enseña ni un instante en este
  const current = copy?.id === releaseSlug ? copy.value : null;
  const loaded = copy?.id === releaseSlug;
  const summary = copySummary(current);
  const empty = isEmptyCopy(current);

  return (
    <>
      <Card
        title="Tu copia"
        action={
          loaded && !empty ? (
            <button
              onClick={() => setEditing(true)}
              className="hit text-sub text-content-secondary underline-offset-4 hover:text-paper hover:underline"
            >
              Editar
            </button>
          ) : undefined
        }
      >
        {!loaded ? (
          <div className="h-10" aria-hidden />
        ) : empty ? (
          <div>
            <p className="text-sub leading-relaxed text-content-muted">
              El estado, lo que pagaste o una nota. Solo lo ves tú.
            </p>
            <Button size="sm" className="mt-3.5" onClick={() => setEditing(true)}>
              Apuntar
            </Button>
          </div>
        ) : (
          <button onClick={() => setEditing(true)} className="block w-full text-left">
            {summary && <p className="text-body text-paper">{summary}</p>}
            {current?.note && (
              <p className={`whitespace-pre-line text-sub leading-relaxed text-content-secondary ${summary ? "mt-1.5" : ""}`}>
                {current.note}
              </p>
            )}
            <p className="mt-2.5 text-caption text-content-muted">Solo lo ves tú</p>
          </button>
        )}
        {onChangeEdition && loaded && (
          <button
            onClick={onChangeEdition}
            className="pressable -mx-5 -mb-5 mt-5 flex w-[calc(100%+2.5rem)] items-center justify-between gap-3 border-t border-line px-5 py-4 text-left text-sub text-content-secondary transition-colors hover:text-paper"
          >
            <span>¿No es esta edición? Cámbiala</span>
            <svg width="7" height="12" viewBox="0 0 7 12" fill="none" aria-hidden className="shrink-0">
              <path d="M1 1l5 5-5 5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
      </Card>

      <CopySheet
        open={editing}
        initial={current ?? EMPTY_COPY}
        onClose={() => setEditing(false)}
        onSave={async (next) => {
          await repo.setCopy(releaseSlug, next);
          setCopy({ id: releaseSlug, value: isEmptyCopy(next) ? null : next });
        }}
      />
    </>
  );
}

function CopySheet({
  open,
  initial,
  onClose,
  onSave,
}: {
  open: boolean;
  initial: Copy;
  onClose: () => void;
  onSave: (copy: Copy) => Promise<void>;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Tu copia" subtitle="Solo lo ves tú" size="auto" width={420}>
      {/* montada solo abierta: cada vez empieza de lo guardado */}
      {open && <CopyForm initial={initial} onClose={onClose} onSave={onSave} />}
    </Sheet>
  );
}

function CopyForm({
  initial,
  onClose,
  onSave,
}: {
  initial: Copy;
  onClose: () => void;
  onSave: (copy: Copy) => Promise<void>;
}) {
  const toast = useToast();
  const [media, setMedia] = useState<Grade | null>(initial.media);
  const [sleeve, setSleeve] = useState<Grade | null>(initial.sleeve);
  const [price, setPrice] = useState(initial.paid === null ? "" : String(initial.paid).replace(".", ","));
  const [note, setNote] = useState(initial.note);
  const [saving, setSaving] = useState(false);

  const paid = parsePrice(price);
  const priceBad = price.trim() !== "" && paid === null;

  const save = async () => {
    if (priceBad) return;
    setSaving(true);
    try {
      await onSave({ note: note.trim(), media, sleeve, paid });
      haptic("success");
      onClose();
    } catch {
      toast.show("No se ha podido guardar. Inténtalo otra vez.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="px-5 pb-5 pt-3">
      <GradePicker label="El disco" value={media} onChange={setMedia} />
      <GradePicker label="La funda" value={sleeve} onChange={setSleeve} className="mt-5" feminine />

      <label className="label mt-6 block text-content-muted" htmlFor="copy-price">
        Lo que pagaste
      </label>
      <div className="relative mt-2">
        <input
          id="copy-price"
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder="0"
          enterKeyHint="done"
          aria-invalid={priceBad}
          className={`h-11 w-full rounded-control border bg-transparent pl-3 pr-9 text-body text-paper outline-none transition-colors ${
            priceBad ? "border-danger" : "border-line-strong focus:border-line-focus"
          }`}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-body text-content-muted">€</span>
      </div>
      {priceBad && <p className="mt-1.5 text-caption text-danger">Escribe solo el número, por ejemplo 24,90</p>}
      {!priceBad && paid !== null && paid > 0 && (
        <p className="mt-1.5 text-caption text-content-muted">{formatPrice(paid)}</p>
      )}

      <label className="label mt-6 block text-content-muted" htmlFor="copy-note">
        Nota
      </label>
      <textarea
        id="copy-note"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={500}
        rows={3}
        placeholder="Firmado, comprado en Madrid, la cara B salta…"
        className="mt-2 w-full resize-none rounded-control border border-line-strong bg-transparent px-3 py-2.5 text-body leading-relaxed text-paper outline-none transition-colors placeholder:text-content-muted focus:border-line-focus"
      />

      <Button variant="primary" block className="mt-6" loading={saving} disabled={priceBad} onClick={save}>
        Guardar
      </Button>
    </div>
  );
}

/**
 * El estado, con la escala de las tiendas y su nombre en palabras.
 *
 * Las siglas son lo que se ve en cualquier tienda de discos, así que se
 * quedan; debajo, en palabras, la que está elegida. Tocar la elegida la quita:
 * no saberlo también es una respuesta.
 */
function GradePicker({
  label,
  value,
  onChange,
  className = "",
  feminine = false,
}: {
  /** la funda es ella: «casi nueva» */
  feminine?: boolean;
  label: string;
  value: Grade | null;
  onChange: (g: Grade | null) => void;
  className?: string;
}) {
  return (
    <fieldset className={className}>
      <legend className="label text-content-muted">{label}</legend>
      <div className="mt-2 grid grid-cols-5 gap-1.5">
        {GRADES.map((g) => {
          const on = value === g;
          return (
            <button
              key={g}
              type="button"
              aria-pressed={on}
              aria-label={`${g}, ${(feminine ? GRADE_LABEL_F[g] : GRADE_LABEL[g]).toLowerCase()}`}
              onClick={() => {
                haptic("tick");
                onChange(on ? null : g);
              }}
              className={`pressable h-10 rounded-full text-sub font-medium transition-colors ${
                on ? "bg-paper text-ink" : "border border-line-strong text-content hover:border-line-focus"
              }`}
            >
              {g}
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 h-4 text-caption text-content-muted">{value ? (feminine ? GRADE_LABEL_F[value][0].toUpperCase() + GRADE_LABEL_F[value].slice(1) : GRADE_LABEL[value]) : "Sin apuntar"}</p>
    </fieldset>
  );
}
