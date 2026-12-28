"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import Avatar from "@/components/ui/Avatar";
import { fileToAvatar } from "@/lib/avatar";
import { FAKE_SESSION } from "@/lib/dev-session";
import { haptic, publicUrl } from "@/lib/platform";
import { ENTRY, Group, Row } from "./Entry";
import { YouDisc } from "./Stage";

export type Identity = { username: string; displayName: string; avatarUrl: string | null };

/** rackr.club/u/vera, sin el https:// delante: es para leerlo, no para pulsarlo */
export const shownUrl = (handle: string) =>
  // en local la dirección sería localhost: en la prueba se enseña la de verdad
  FAKE_SESSION ? `rackr.club/u/${handle}` : publicUrl(`/u/${handle}`).replace(/^https?:\/\//, "");

/** Tu nombre y tu cara. La dirección sale del nombre. */
export default function NameStep({
  value,
  onChange,
  googleAvatar,
  error,
  onError,
}: {
  value: Identity;
  onChange: (patch: Partial<Identity>) => void;
  /** la que llegó con la cuenta: se puede volver a ella */
  googleAvatar: string | null;
  error: string | null;
  onError: (e: string | null) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const { username, displayName, avatarUrl } = value;
  const short = displayName.trim().length < 3;
  // con teclado de verdad, ya puesto para escribir; en el teléfono taparía media pantalla
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const t = setTimeout(() => nameRef.current?.focus({ preventScroll: true }), 450);
    return () => clearTimeout(t);
  }, []);
  return (
    <>
      {/* tu vinilo, como va quedando; en un ordenador está al lado, en grande */}
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        aria-label={avatarUrl ? "Cambiar la foto" : "Poner una foto"}
        className="pressable mb-8 h-[min(66vw,32dvh)] w-[min(66vw,32dvh)] rounded-full lg:hidden"
      >
        <YouDisc who={{ name: displayName, handle: username, photo: avatarUrl }} />
      </button>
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

      <Group>
        <Row>
          <input
            ref={nameRef}
            value={displayName}
            onChange={(e) => onChange({ displayName: e.target.value })}
            aria-label="Tu nombre"
            placeholder="Tu nombre"
            autoComplete="name"
            enterKeyHint="done"
            maxLength={60}
            className={ENTRY}
          />
        </Row>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="flex h-[52px] w-full items-center gap-3 px-4 text-left text-body text-content-secondary transition-colors duration-base hover:bg-paper/[0.04] hover:text-paper"
        >
          <span className="flex-1">{avatarUrl ? "Cambiar la foto" : "Añadir una foto"}</span>
          {avatarUrl ? (
            <Avatar name={displayName || "?"} handle={username} src={avatarUrl} size="sm" />
          ) : (
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden className="mr-0.5 text-content-muted">
              <path d="M9 3.5V14.5M3.5 9H14.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          )}
        </button>
      </Group>
      {/* la dirección es el nombre: se enseña y no se toca. El hueco está siempre, para que nada salte */}
      <p className="mt-3 h-5 max-w-full truncate text-caption text-content-muted">
        {displayName.trim() && username && (
          // con una o dos letras aún se está escribiendo: se espera a ver si sigue
          <motion.span
            key={short ? "corto" : "largo"}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3, delay: short ? 0.8 : 0 }}
          >
            {shownUrl(username)}
          </motion.span>
        )}
      </p>
      {googleAvatar && avatarUrl !== googleAvatar && (
        <button
          type="button"
          onClick={() => onChange({ avatarUrl: googleAvatar })}
          className="pressable hit mt-4 text-sub text-content-muted transition-colors hover:text-paper"
        >
          Volver a la foto de Google
        </button>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sub text-danger">
          {error}
        </p>
      )}
    </>
  );
}
