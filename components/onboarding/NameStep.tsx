"use client";

import { useRef } from "react";
import Avatar from "@/components/ui/Avatar";
import { fileToAvatar } from "@/lib/avatar";
import { normaliseHandle } from "@/lib/handle";
import { FAKE_SESSION } from "@/lib/dev-session";
import { haptic, publicUrl } from "@/lib/platform";
import { YouDisc } from "./Stage";
import type { useHandleCheck } from "@/hooks/useHandleCheck";

export type Identity = { username: string; displayName: string; avatarUrl: string | null };

/** rackr.club/u/vera, sin el https:// delante: es para leerlo, no para pulsarlo */
export const shownUrl = (handle: string) =>
  // en local la dirección sería localhost: en la prueba se enseña la de verdad
  FAKE_SESSION ? `rackr.club/u/${handle}` : publicUrl(`/u/${handle}`).replace(/^https?:\/\//, "");

const FIELD = "bg-transparent text-paper outline-none placeholder:text-content-faint";

/** Tu cara, tu nombre y tu @, escritos donde van a salir: sin casillas. */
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
      <div className="relative flex flex-col items-center [@media(min-height:700px)]:py-[88px] lg:!py-0">
        {/* tu vinilo, con tu cara de galleta; en un ordenador está al lado, en grande */}
        <span className="absolute top-0 hidden h-[264px] w-[264px] lg:!hidden [@media(min-height:700px)]:block">
          <YouDisc who={{ name: displayName, handle: username, photo: null }} />
        </span>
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
            className="pressable hit mt-5 text-sub text-content-muted transition-colors hover:text-paper"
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

      <input
        value={displayName}
        onChange={(e) => onChange({ displayName: e.target.value })}
        aria-label="Tu nombre"
        placeholder="Tu nombre"
        autoComplete="name"
        enterKeyHint="next"
        maxLength={60}
        className={`${FIELD} mt-8 h-12 [@media(min-height:700px)]:mt-4 lg:!mt-8 w-full border-b border-line text-center !text-title font-medium transition-colors focus:border-line-focus`}
      />
      <label className="flex h-14 w-full items-center justify-center border-b border-line text-body transition-colors focus-within:border-line-focus">
        <span aria-hidden className="text-content-faint">@</span>
        <input
          value={username}
          onChange={(e) => {
            onChange({ username: normaliseHandle(e.target.value) });
            onError(null);
          }}
          aria-label="Tu usuario"
          aria-describedby="handle-status"
          aria-invalid={check.state === "invalid" || check.state === "taken"}
          placeholder="tu_nombre"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="username"
          spellCheck={false}
          enterKeyHint="done"
          maxLength={24}
          // tan ancho como lo escrito: así la @ y el nombre van juntos y al centro
          className={`${FIELD} min-w-0 max-w-full [field-sizing:content]`}
          size={Math.max(username.length, 9)}
        />
      </label>

      {/* la dirección que sale del nombre y si está libre, mientras se escribe;
          con su alto puesto, para que lo de debajo no salte */}
      <div
        id="handle-status"
        aria-live="polite"
        className="mt-4 flex min-h-5 flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-caption"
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
          className="pressable mt-3 inline-flex h-11 max-w-full items-center gap-1.5 rounded-full bg-fill px-4 text-sub text-paper transition-colors hover:bg-fill-strong"
        >
          <span className="text-content-muted">Prueba</span>
          <span className="truncate">@{check.suggestion}</span>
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
