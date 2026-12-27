"use client";

import { useEffect, useRef, useState } from "react";
import Avatar from "@/components/ui/Avatar";
import { useToast } from "@/components/ui/Toast";
import { useHandleCheck } from "@/hooks/useHandleCheck";
import { useRepository } from "@/hooks/useRepository";
import { useSession } from "@/hooks/useSession";
import { fileToAvatar } from "@/lib/avatar";
import { normaliseHandle } from "@/lib/handle";
import { publicUrl } from "@/lib/platform";
import { PROFILE_EVENT } from "@/lib/site";
import type { Profile } from "@/lib/data/types";

type Draft = Pick<Profile, "displayName" | "username" | "bio" | "avatarUrl">;

const draftOf = (p: Profile | null): Draft => ({
  displayName: p?.displayName ?? "",
  username: p?.username ?? "",
  bio: p?.bio ?? "",
  avatarUrl: p?.avatarUrl ?? null,
});

/**
 * Lo que se está escribiendo de un perfil, y cómo se guarda.
 *
 * Aparte del formulario para que sobreviva a él: en Ajustes se puede mirar
 * otra sección a medias y al volver sigue lo escrito.
 */
export function useProfileDraft(profile: Profile | null, open: boolean, onSaved?: (p: Profile) => void) {
  const repo = useRepository();
  const toast = useToast();
  const { user, session } = useSession();
  const [draft, setDraft] = useState<Draft>(() => draftOf(profile));
  const [saving, setSaving] = useState(false);
  /* el @ se comprueba mientras se escribe, y si está cogido trae una
     alternativa que sí está libre (hooks/useHandleCheck, el mismo de la
     bienvenida) */
  const check = useHandleCheck(draft.username, {
    current: profile?.username,
    userId: user?.id,
    enabled: Boolean(session),
  });

  // reopening after a cancel must not show yesterday's half-typed edit
  // (por su contenido: al volver a la pestaña la sesión trae el mismo perfil en
  // otro objeto, y borraba lo que se estaba escribiendo)
  const saved = JSON.stringify(draftOf(profile));
  useEffect(() => {
    if (open) setDraft(JSON.parse(saved) as Draft);
  }, [open, saved]);

  const was = draftOf(profile);
  const dirty = Boolean(profile) && (Object.keys(was) as (keyof Draft)[]).some((k) => draft[k] !== was[k]);

  const save = async (): Promise<boolean> => {
    setSaving(true);
    try {
      const next = await repo.updateProfile({
        displayName: draft.displayName.trim(),
        username: check.handle,
        bio: draft.bio.trim(),
        avatarUrl: draft.avatarUrl,
      });
      onSaved?.(next);
      // la barra y el perfil que haya debajo enseñan lo mismo
      window.dispatchEvent(new CustomEvent<Profile>(PROFILE_EVENT, { detail: next }));
      toast.show("Perfil actualizado");
      return true;
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "No se pudo guardar.", { tone: "error" });
      return false;
    } finally {
      setSaving(false);
    }
  };

  return {
    draft,
    set: (part: Partial<Draft>) => setDraft((d) => ({ ...d, ...part })),
    reset: () => setDraft(draftOf(profile)),
    check,
    dirty,
    saving,
    canSave: dirty && !check.blocked,
    save,
  };
}

export type ProfileDraft = ReturnType<typeof useProfileDraft>;

/** Foto, nombre, usuario y bio: los mismos campos desde tu perfil y desde Ajustes. */
export default function ProfileFields({ form }: { form: ProfileDraft }) {
  const { draft, set, check } = form;
  const { displayName, username, bio, avatarUrl } = draft;
  const handleState = check.state;
  const { user } = useSession();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  // the picture Google handed over at sign-in, still reachable after you have
  // replaced it — changing your mind should not mean going to find it again
  const googleAvatar =
    (user?.user_metadata?.avatar_url as string | undefined) ??
    (user?.user_metadata?.picture as string | undefined) ??
    null;

  return (
    <>
      {/* The photo is a button, not a label with a button next to it: the
          thing you want to press is the picture of yourself. */}
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="pressable relative shrink-0 rounded-full"
          aria-label="Cambiar la foto"
        >
          <Avatar name={displayName || "?"} handle={username} src={avatarUrl} size="xl" />
          <span className="absolute inset-0 flex items-end justify-center rounded-full bg-gradient-to-t from-ink/75 to-transparent pb-2 text-caption font-medium text-paper">
            Cambiar
          </span>
        </button>
        <div className="min-w-0 text-sub text-content-muted">
          <p>
            {avatarUrl && avatarUrl === googleAvatar
              ? "Tu foto de Google."
              : "Se recorta cuadrada desde el centro y se guarda pequeña."}
          </p>
          <div className="mt-2 flex flex-wrap gap-3">
            {googleAvatar && avatarUrl !== googleAvatar && (
              <button
                type="button"
                onClick={() => set({ avatarUrl: googleAvatar })}
                className="pressable text-sub text-content-secondary underline-offset-4 hover:text-paper hover:underline"
              >
                Usar la de Google
              </button>
            )}
            {avatarUrl && (
              <button
                type="button"
                onClick={() => set({ avatarUrl: null })}
                className="pressable text-sub text-content-muted underline-offset-4 hover:text-paper hover:underline"
              >
                Quitar la foto
              </button>
            )}
          </div>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            // reset first, so picking the same file twice still fires
            e.target.value = "";
            if (!file) return;
            try {
              set({ avatarUrl: await fileToAvatar(file) });
            } catch (err) {
              toast.show(err instanceof Error ? err.message : "No se pudo leer la imagen.", {
                tone: "error",
              });
            }
          }}
        />
      </div>

      <Field label="Nombre" hint={`${displayName.length}/40`}>
        <input
          value={displayName}
          maxLength={40}
          onChange={(e) => set({ displayName: e.target.value })}
          className={inputCls}
        />
      </Field>

      <Field
        label="Nombre de usuario"
        hint={
          handleState === "checking"
            ? "Comprobando…"
            : handleState === "free"
              ? "Libre"
              : handleState === "taken"
                ? "Cogido"
                : handleState === "invalid"
                  ? (check.hint ?? "Solo minúsculas, números y _ (3–24)")
                  : undefined
        }
        tone={handleState === "taken" || handleState === "invalid" ? "error" : "default"}
      >
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-body text-content-faint">
            @
          </span>
          <input
            value={username}
            maxLength={24}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            onChange={(e) => set({ username: normaliseHandle(e.target.value) })}
            className={`${inputCls} pl-7`}
          />
        </div>
        <p className="mt-1.5 break-all text-caption text-content-faint">
          {publicUrl(`/u/${check.handle || "…"}`).replace(/^https?:\/\//, "")}
        </p>
        {check.suggestion && (
          <button
            type="button"
            onClick={() => set({ username: check.suggestion! })}
            className="pressable mt-2 rounded-full border border-line-strong px-3 py-1.5 text-sub text-content transition-colors hover:border-line-focus"
          >
            Prueba @{check.suggestion}
          </button>
        )}
      </Field>

      <Field label="Sobre ti" hint={`${bio.length}/160`}>
        <textarea
          value={bio}
          maxLength={160}
          rows={3}
          onChange={(e) => set({ bio: e.target.value })}
          className={`${inputCls} h-auto resize-none py-3 leading-relaxed`}
        />
      </Field>
    </>
  );
}

const inputCls =
  "h-11 w-full rounded-control border border-line-strong bg-transparent px-3 text-body text-paper outline-none placeholder:text-content-faint focus:border-line-focus transition-colors duration-fast";

function Field({
  label,
  hint,
  tone = "default",
  children,
}: {
  label: string;
  hint?: string;
  tone?: "default" | "error";
  children: React.ReactNode;
}) {
  return (
    <label className="mt-6 block">
      <span className="flex items-baseline justify-between">
        <span className="label text-content-muted">{label}</span>
        {hint && (
          <span className={`text-caption ${tone === "error" ? "text-danger" : "text-content-faint"}`}>
            {hint}
          </span>
        )}
      </span>
      <span className="mt-2 block">{children}</span>
    </label>
  );
}
