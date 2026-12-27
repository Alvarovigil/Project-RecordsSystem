"use client";

import { useRef } from "react";
import Avatar from "@/components/ui/Avatar";
import { fileToAvatar } from "@/lib/avatar";
import { normaliseHandle } from "@/lib/handle";
import { FAKE_SESSION } from "@/lib/dev-session";
import { haptic, publicUrl } from "@/lib/platform";
import type { useHandleCheck } from "@/hooks/useHandleCheck";

export type Identity = { username: string; displayName: string; avatarUrl: string | null };

/** rackr.club/u/vera, sin el https:// delante: es para leerlo, no para pulsarlo */
export const shownUrl = (handle: string) =>
  // en local la dirección sería localhost: en la prueba se enseña la de verdad
  FAKE_SESSION ? `rackr.club/u/${handle}` : publicUrl(`/u/${handle}`).replace(/^https?:\/\//, "");

const FIELD = "w-full min-w-0 bg-transparent py-3.5 text-body text-paper outline-none placeholder:text-content-faint";

/** Tu cara, tu nombre y tu @, con la dirección que sale de él escrita debajo. */
export default function NameStep({
  value,
  onChange,
  check,
  googleAvatar,
  error,
  onError,
}: {
  value: Identity;
  onChange: (patch: Partial<Identity>) => void;
  check: ReturnType<typeof useHandleCheck>;
  /** la que llegó con la cuenta: se puede volver a ella */
  googleAvatar: string | null;
  error: string | null;
  onError: (e: string | null) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const { username, displayName, avatarUrl } = value;
  return (
    <>
      <div className="flex flex-col items-center">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          aria-label={avatarUrl ? "Cambiar la foto" : "Poner una foto"}
          className="pressable relative rounded-full transition-opacity hover:opacity-90"
        >
          <Avatar name={displayName || "?"} handle={username} src={avatarUrl} size="xl" />
          <span className="absolute -bottom-0.5 -right-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-paper text-ink ring-4 ring-surface">
            <svg width="15" height="15" viewBox="0 0 14 14" fill="none" aria-hidden>
              <path d="M2 4.6h2.2L5.2 3h3.6l1 1.6H12v6.2H2z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
              <circle cx="7" cy="7.6" r="1.9" stroke="currentColor" strokeWidth="1.2" />
            </svg>
          </span>
        </button>
        {googleAvatar && avatarUrl !== googleAvatar && (
          <button
            type="button"
            onClick={() => onChange({ avatarUrl: googleAvatar })}
            className="pressable hit mt-4 text-sub text-content-muted transition-colors hover:text-paper"
          >
            Volver a la de Google
          </button>
        )}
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

      <div className="mt-8 divide-y divide-line overflow-hidden rounded-lg bg-fill-subtle">
        <label className="flex items-center gap-3 px-4">
          <span className="w-20 shrink-0 text-sub text-content-muted">Nombre</span>
          <input
            value={displayName}
            onChange={(e) => onChange({ displayName: e.target.value })}
            placeholder="Como te llaman"
            autoComplete="name"
            enterKeyHint="next"
            maxLength={60}
            className={FIELD}
          />
        </label>
        <label className="flex items-center gap-3 px-4">
          <span className="w-20 shrink-0 text-sub text-content-muted">Usuario</span>
          <span className="flex min-w-0 flex-1 items-center">
            <span aria-hidden className="text-body text-content-faint">@</span>
            <input
              value={username}
              onChange={(e) => {
                onChange({ username: normaliseHandle(e.target.value) });
                onError(null);
              }}
              aria-describedby="handle-status"
              aria-invalid={check.state === "invalid" || check.state === "taken"}
              placeholder="tu_nombre"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="username"
              spellCheck={false}
              enterKeyHint="done"
              maxLength={24}
              className={FIELD}
            />
          </span>
        </label>
      </div>

      {/* la dirección que sale del nombre y si está libre, mientras se escribe;
          con su alto puesto, para que lo de debajo no salte */}
      <div
        id="handle-status"
        aria-live="polite"
        className="mt-3 flex min-h-5 flex-wrap items-center gap-x-2 gap-y-0.5 px-4 text-caption"
      >
        {check.state === "invalid" ? (
          <span className="text-content-secondary">{check.hint}</span>
        ) : (
          <>
            <span className="min-w-0 break-all text-content-muted">{shownUrl(check.handle || "tu_nombre")}</span>
            {check.state === "checking" && <span className="text-content-faint">Mirando…</span>}
            {check.state === "free" && <span className="text-paper">Libre</span>}
            {check.state === "taken" && <span className="text-danger">Cogido</span>}
          </>
        )}
      </div>
      {check.state === "taken" && check.suggestion && (
        <button
          type="button"
          onClick={() => {
            haptic("tick");
            onChange({ username: check.suggestion! });
            onError(null);
          }}
          className="pressable ml-4 mt-2 inline-flex h-11 max-w-full items-center gap-1.5 rounded-full bg-fill px-4 text-sub text-paper transition-colors hover:bg-fill-strong"
        >
          <span className="text-content-muted">Prueba</span>
          <span className="truncate">@{check.suggestion}</span>
        </button>
      )}
      {error && (
        <p role="alert" className="mt-3 px-4 text-sub text-danger">
          {error}
        </p>
      )}
    </>
  );
}
