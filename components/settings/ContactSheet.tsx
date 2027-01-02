"use client";

import { useEffect, useId, useRef, useSyncExternalStore } from "react";
import Button from "@/components/ui/Button";
import Sheet from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { useDevice } from "@/hooks/useDevice";
import { useSession } from "@/hooks/useSession";
import { previousPath } from "@/lib/nav-history";
import {
  editSupport,
  emptySupport,
  finishSupport,
  openSupport,
  readSupport,
  sendSupport,
  supportLength,
  supportPath,
  watchSupport,
} from "@/lib/support-draft";
import { SUPPORT_MAX, type SupportKind } from "@/lib/support";

const KINDS: { value: SupportKind; label: string; ask: string }[] = [
  { value: "problem", label: "Un problema", ask: "Qué ha pasado y qué estabas haciendo" },
  { value: "question", label: "Una duda", ask: "Qué quieres saber" },
  { value: "idea", label: "Una idea", ask: "Qué añadirías o cambiarías" },
  { value: "other", label: "Otra cosa", ask: "Cuéntanos" },
];

/** Escribirnos sin salir de Rackr: un problema, una duda, una idea o lo que sea. */
export default function ContactSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useSession();
  const { isPhone } = useDevice();
  const toast = useToast();
  const id = useId();
  const draft = useSyncExternalStore(watchSupport, readSupport, emptySupport);
  const who = user?.id;
  /** si sigue abierta cuando llega la respuesta: si no, hay que decirlo fuera */
  const watching = useRef(false);

  useEffect(() => {
    if (!open || !who) return;
    openSupport(who);
    watching.current = true;
    return () => {
      watching.current = false;
    };
  }, [open, who]);

  if (!user) return null;

  const sent = draft.state === "sent";
  const sending = draft.state === "sending";
  const length = supportLength(draft.text);
  const over = length - SUPPORT_MAX;
  const ready = length > 0 && over <= 0;
  const problem =
    over > 0
      ? `Es demasiado largo: ${over === 1 ? "sobra 1 carácter" : `sobran ${over.toLocaleString("es")} caracteres`}.`
      : draft.error;

  const close = () => {
    onClose();
    finishSupport();
  };
  const send = async () => {
    if (!ready || sending) return;
    const ok = await sendSupport({
      path: supportPath(window.location.pathname, previousPath("/ajustes")),
      viewport: `${window.innerWidth}x${window.innerHeight}`,
    });
    if (watching.current) return;
    if (ok) finishSupport();
    toast.show(
      ok ? "Mensaje enviado. Gracias por escribirnos." : "Tu mensaje no se ha enviado. Sigue en «Ayuda y contacto».",
      ok ? undefined : { tone: "error" },
    );
  };

  return (
    <Sheet open={open} onClose={close} title="Ayuda y contacto" size="page" width={440}>
      {/* la misma altura al enviarlo: la ventana no da un salto */}
      <div className="flex min-h-[392px] flex-1 flex-col">
        {sent ? (
          <Sent email={user.email} onClose={close} />
        ) : (
          <>
            <div className="flex flex-1 flex-col px-5 pt-5">
              <fieldset disabled={sending} className="min-w-0">
                <legend className="sr-only">De qué va</legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-1.5">
                  {KINDS.map((k) => (
                    <label
                      key={k.value}
                      className="pressable flex h-11 cursor-pointer select-none items-center justify-center whitespace-nowrap rounded-full bg-fill text-sub font-medium text-content-secondary transition-colors duration-fast hover:text-paper has-[:checked]:bg-paper has-[:checked]:text-ink has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-line-focus has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-ink sm:h-9"
                    >
                      <input
                        type="radio"
                        name={`${id}-kind`}
                        className="sr-only"
                        checked={draft.kind === k.value}
                        onChange={() => editSupport({ kind: k.value })}
                      />
                      {k.label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <textarea
                // en el teléfono no: taparía media pantalla con el teclado antes de leer nada
                autoFocus={!isPhone}
                aria-label="Tu mensaje"
                aria-describedby={`${id}-notes`}
                aria-invalid={over > 0 || undefined}
                value={draft.text}
                readOnly={sending}
                onChange={(e) => editSupport({ text: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void send();
                }}
                placeholder={KINDS.find((k) => k.value === draft.kind)?.ask}
                className={`mt-4 min-h-[136px] w-full flex-1 resize-none rounded-field border border-line-strong bg-transparent px-3 py-2.5 text-body text-paper outline-none transition-opacity placeholder:text-content-faint focus:border-line-focus sm:min-h-[160px] ${sending ? "opacity-60" : ""}`}
              />
              <div id={`${id}-notes`} className="space-y-1 py-3.5 text-caption text-content-muted">
                <p className="break-words text-content-secondary">
                  Te contestaremos {user.email ? <>a {user.email}</> : "al correo de tu cuenta"}.
                </p>
                {/* el fallo, en el sitio de la nota: la ventana no crece */}
                <div className="min-h-[36px]">
                  {problem ? (
                    <p role="alert" className="text-sub leading-snug text-danger">
                      {problem}
                    </p>
                  ) : (
                    <p>Para ayudarte, se adjunta en qué pantalla estabas y tu navegador.</p>
                  )}
                </div>
              </div>
            </div>
            <div className="sticky bottom-0 border-t border-line bg-surface/95 px-5 py-3 backdrop-blur-md sm:bg-ink/95">
              <Button variant="primary" block loading={sending} disabled={!ready} onClick={() => void send()}>
                {sending ? "Enviando" : "Enviar"}
              </Button>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}

function Sent({ email, onClose }: { email?: string; onClose: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  // el botón de «Enviar» ya no está: el teclado sigue por aquí
  useEffect(() => button.current?.focus({ preventScroll: true }), []);
  return (
    <>
      <div role="status" className="flex flex-1 flex-col items-center justify-center px-8 py-10 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-fill text-success">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
            <path d="M4.5 10.5 8.3 14.3 15.8 6.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <p className="mt-5 text-heading font-medium text-paper">Mensaje enviado</p>
        <p className="mt-1.5 max-w-full break-words text-body text-content-secondary">
          Gracias por escribirnos.
          <br />
          Te contestaremos {email ? `a ${email}` : "al correo de tu cuenta"}.
        </p>
      </div>
      <div className="px-5 py-3">
        <Button ref={button} block onClick={onClose}>
          Cerrar
        </Button>
      </div>
    </>
  );
}
