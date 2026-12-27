"use client";

import { useEffect, useRef, useState } from "react";
import Button from "@/components/ui/Button";
import Sheet from "@/components/ui/Sheet";
import Confirm from "@/components/ui/Confirm";
import Avatar from "@/components/ui/Avatar";
import { useToast } from "@/components/ui/Toast";
import { useRepository } from "@/hooks/useRepository";
import { useSession } from "@/hooks/useSession";
import { fileToAvatar } from "@/lib/avatar";
import { useHandleCheck } from "@/hooks/useHandleCheck";
import { normaliseHandle } from "@/lib/handle";
import { publicUrl } from "@/lib/platform";
import ProfileHero from "@/components/community/ProfileHero";
import { useDevice } from "@/hooks/useDevice";
import { standoutsOf } from "@/lib/collection-portrait";
import { coverFor } from "@/lib/cover";
import type { Vinyl } from "@/lib/types";
import type { Profile, ProfileStats } from "@/lib/data/types";

/**
 * Editing who you are.
 *
 * The handle is the only field that can fail, so it is the only one that gets
 * validated while you type — checked after you stop, never on every keystroke,
 * and answered in place. Telling someone their username was taken *after* they
 * press Save is the classic version of this form, and it is the one that makes
 * people abandon it.
 *
 * Save is disabled until something actually changed. A form whose primary
 * button is always live invites a pointless round trip and, worse, makes
 * "nothing happened" look identical to "it worked".
 *
 * En pantalla ancha, al lado, tu página pública tal y como quedará: se escribe
 * mirando el resultado y no imaginándolo.
 */
export default function EditProfileSheet({
  open,
  onClose,
  profile,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  profile: Profile;
  onSaved: (p: Profile) => void;
}) {
  const repo = useRepository();
  const { isPhone } = useDevice();
  const { user, session } = useSession();
  const toast = useToast();
  // the picture Google handed over at sign-in, still reachable after you have
  // replaced it — changing your mind should not mean going to find it again
  const googleAvatar =
    (user?.user_metadata?.avatar_url as string | undefined) ??
    (user?.user_metadata?.picture as string | undefined) ??
    null;
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const [saving, setSaving] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile.avatarUrl);
  const fileRef = useRef<HTMLInputElement>(null);
  /* el @ se comprueba mientras se escribe, y si está cogido trae una
     alternativa que sí está libre (hooks/useHandleCheck, el mismo de la
     bienvenida) */
  const check = useHandleCheck(username, { current: profile.username, userId: user?.id, enabled: Boolean(session) });
  const handleState = check.state;

  // reopening after a cancel must not show yesterday's half-typed edit
  useEffect(() => {
    if (!open) return;
    setDisplayName(profile.displayName);
    setUsername(profile.username);
    setBio(profile.bio);
    setAvatarUrl(profile.avatarUrl);
  }, [open, profile]);


  const dirty =
    displayName !== profile.displayName ||
    username !== profile.username ||
    bio !== profile.bio ||
    avatarUrl !== profile.avatarUrl;
  const blocked = handleState === "taken" || handleState === "invalid" || handleState === "checking" || handleState === "idle";

  /* Escape o un clic fuera borraban lo escrito sin avisar. En el móvil aún no
     se pregunta: al arrastrar, la hoja ya ha salido de la pantalla cuando
     avisa de que se cierra. */
  const [leaving, setLeaving] = useState(false);
  const close = () => (dirty && !isPhone && !saving ? setLeaving(true) : onClose());

  const save = async () => {
    setSaving(true);
    try {
      const next = await repo.updateProfile({
        displayName: displayName.trim(),
        username: check.handle,
        bio: bio.trim(),
        avatarUrl,
      });
      onSaved(next);
      onClose();
      toast.show("Perfil actualizado");
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "No se pudo guardar.", { tone: "error" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
    <Sheet
      open={open}
      onClose={close}
      title="Editar perfil"
      size="tall"
      width={880}
      action={
        <Button size="sm" variant="primary" disabled={!dirty || blocked} loading={saving} onClick={save}>
          Guardar
        </Button>
      }
    >
      {/* en una ventana baja se desplaza el formulario y la vista previa no */}
      <div className={isPhone ? undefined : "grid min-h-0 flex-1 grid-cols-2"}>
      <div className={`px-5 py-5 ${isPhone ? "" : "scroll-y min-h-0 overflow-y-auto px-6"}`}>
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
                  onClick={() => setAvatarUrl(googleAvatar)}
                  className="pressable text-sub text-content-secondary underline-offset-4 hover:text-paper hover:underline"
                >
                  Usar la de Google
                </button>
              )}
              {avatarUrl && (
                <button
                  type="button"
                  onClick={() => setAvatarUrl(null)}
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
                setAvatarUrl(await fileToAvatar(file));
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
            onChange={(e) => setDisplayName(e.target.value)}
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
              onChange={(e) => setUsername(normaliseHandle(e.target.value))}
              className={`${inputCls} pl-7`}
            />
          </div>
          <p className="mt-1.5 break-all text-caption text-content-faint">
            {publicUrl(`/u/${check.handle || "…"}`).replace(/^https?:\/\//, "")}
          </p>
          {check.suggestion && (
            <button
              type="button"
              onClick={() => setUsername(check.suggestion!)}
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
            onChange={(e) => setBio(e.target.value)}
            className={`${inputCls} h-auto resize-none py-3 leading-relaxed`}
          />
        </Field>
      </div>
      {!isPhone && open && (
        <Preview
          profile={profile}
          draft={{ displayName: displayName.trim(), username: check.handle || username, bio: bio.trim(), avatarUrl }}
        />
      )}
      </div>
    </Sheet>
    <Confirm
      open={open && leaving}
      onClose={() => setLeaving(false)}
      title="Se perderá lo que has cambiado"
      body="Aún no has guardado los cambios de tu perfil."
      confirmLabel="Salir sin guardar"
      cancelLabel="Seguir editando"
      // después de la pregunta, no a la vez: así el foco vuelve por su orden
      onConfirm={() => setTimeout(onClose, 0)}
    />
    </>
  );
}

/** Tu página pública, con lo que hay escrito ahora mismo en el formulario. */
function Preview({
  profile,
  draft,
}: {
  profile: Profile;
  draft: Pick<Profile, "displayName" | "username" | "bio" | "avatarUrl">;
}) {
  const repo = useRepository();
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [backdrop, setBackdrop] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    repo
      .profileStats(profile.id)
      .then((s) => alive && setStats(s))
      .catch(() => {});
    // el mismo fondo que el perfil: el disco que más veces has colocado
    void (async () => {
      const lists = (await repo.listsOfProfile(profile.id)).slice(0, 8);
      const buckets = await Promise.all(lists.map((l) => repo.releasesOfList(l.id).catch(() => [] as Vinyl[])));
      const filed = new Map<string, number>();
      const byId = new Map<string, Vinyl>();
      for (const v of buckets.flat()) {
        byId.set(v.id, v);
        filed.set(v.id, (filed.get(v.id) ?? 0) + 1);
      }
      const top = standoutsOf([...byId.values()], filed, 1)[0];
      if (alive && top) setBackdrop(coverFor(top));
    })().catch(() => {});
    return () => {
      alive = false;
    };
  }, [repo, profile.id]);

  return (
    <section aria-label="Vista previa de tu página" className="min-w-0 overflow-hidden border-l border-line pb-8">
      <ProfileHero profile={{ ...draft, verified: profile.verified }} backdrop={backdrop} stats={stats} taste={null} mine preview />
      <p className="mt-7 px-6 text-center text-caption text-content-faint">Así se verá tu página</p>
    </section>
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
