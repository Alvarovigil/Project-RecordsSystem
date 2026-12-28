"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { fileToAvatar } from "@/lib/avatar";
import { FAKE_SESSION } from "@/lib/dev-session";
import { normaliseHandle } from "@/lib/handle";
import { haptic, publicUrl } from "@/lib/platform";
import type { useHandleCheck } from "@/hooks/useHandleCheck";
import { COLUMN, FIELD } from "./Entry";

export type Identity = { username: string; displayName: string; avatarUrl: string | null };

/** rackr.club/u/vera, sin el https:// delante: es para leerlo, no para pulsarlo */
export const shownUrl = (handle: string) =>
  // en local la dirección sería localhost: en la prueba se enseña la de verdad
  FAKE_SESSION ? `rackr.club/u/${handle}` : publicUrl(`/u/${handle}`).replace(/^https?:\/\//, "");

const BOX = `flex h-[52px] items-center rounded-[16px] transition-shadow duration-base focus-within:ring-paper/40 ${FIELD}`;
const INPUT = "h-full min-w-0 flex-1 bg-transparent text-body text-paper outline-none placeholder:text-content-muted";

/**
 * Cómo te llamas: el apodo, que es único y es tu dirección, y el nombre completo.
 *
 * El apodo se escribe ya como va a quedar. Si está cogido se dice, y se ofrece
 * uno parecido que sí está libre. El nombre completo puede quedarse en blanco.
 */
export default function NameStep({
  value,
  check,
  onChange,
  onSubmit,
  error,
  onError,
}: {
  value: Identity;
  check: Pick<ReturnType<typeof useHandleCheck>, "state" | "hint" | "suggestion">;
  onChange: (patch: Partial<Identity>) => void;
  /** con Intro se sigue */
  onSubmit: () => void;
  error: string | null;
  onError: (e: string | null) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const nickRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const { username, displayName, avatarUrl } = value;
  // con una o dos letras aún se está escribiendo: se espera a ver si sigue
  const short = username.length < 3;
  // con teclado de verdad, ya puesto para escribir; en el teléfono taparía media pantalla
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const t = setTimeout(() => nickRef.current?.focus({ preventScroll: true }), 450);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className={COLUMN}>
      <div className={`${BOX} pl-4 pr-1`}>
        <input
          ref={nickRef}
          value={username}
          onChange={(e) => onChange({ username: normaliseHandle(e.target.value) })}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) nameRef.current?.focus();
          }}
          aria-label="Tu apodo"
          aria-describedby="nick-note"
          aria-invalid={check.state === "taken" || (check.state === "invalid" && !short)}
          placeholder="Apodo"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="next"
          className={INPUT}
        />
        <button
          type="button"
          onClick={() => {
            haptic("tick");
            fileRef.current?.click();
          }}
          aria-label={avatarUrl ? "Cambiar la foto" : "Añadir una foto"}
          title={avatarUrl ? "Cambiar la foto" : "Añadir una foto"}
          className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-content-muted transition-colors hover:text-paper"
        >
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatarUrl} alt="" referrerPolicy="no-referrer" className="h-8 w-8 rounded-full object-cover" />
          ) : (
            <svg
              width="22"
              height="22"
              viewBox="0 0 22 22"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M3 8 A1.8 1.8 0 0 1 4.8 6.2 H6.9 L8.3 4.2 H13.7 L15.1 6.2 H17.2 A1.8 1.8 0 0 1 19 8 V15.6 A1.8 1.8 0 0 1 17.2 17.4 H4.8 A1.8 1.8 0 0 1 3 15.6 Z" />
              <circle cx="11" cy="11.6" r="3.1" />
            </svg>
          )}
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // para que elegir otra vez la misma también cuente
          if (!file) return;
          try {
            onChange({ avatarUrl: await fileToAvatar(file) });
            onError(null);
          } catch (err) {
            onError(err instanceof Error ? err.message : "No se ha podido leer la imagen.");
          }
        }}
      />
      {/* El hueco está siempre, para que nada salte */}
      <p id="nick-note" aria-live="polite" className="mb-3 mt-2 h-5 truncate text-caption text-content-muted">
        {username && (
          <motion.span
            key={check.state === "taken" ? "cogido" : short ? "corto" : "libre"}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3, delay: short ? 0.8 : 0 }}
          >
            {check.state === "taken" ? (
              <>
                Ya está cogido.
                {check.suggestion && (
                  <button
                    type="button"
                    onClick={() => onChange({ username: check.suggestion! })}
                    className="pressable hit ml-1.5 text-paper underline decoration-paper/30 underline-offset-4 hover:decoration-paper"
                  >
                    Usar {check.suggestion}
                  </button>
                )}
              </>
            ) : (
              (check.hint ?? shownUrl(username))
            )}
          </motion.span>
        )}
      </p>
      <div className={`${BOX} px-4`}>
        <input
          ref={nameRef}
          value={displayName}
          onChange={(e) => onChange({ displayName: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) onSubmit();
          }}
          aria-label="Tu nombre completo, opcional"
          placeholder="Nombre completo (opcional)"
          autoComplete="name"
          enterKeyHint="done"
          maxLength={40}
          className={INPUT}
        />
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sub text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
