"use client";

import { useEffect, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { getRepository, resetRepository } from "@/lib/data";
import { migrateLocalLibrary, localLibraryMigrated, localLibrarySize } from "@/lib/migrate";
import { useSession } from "@/hooks/useSession";
import Avatar from "@/components/ui/Avatar";
import { fileToAvatar } from "@/lib/avatar";
import { useDevice } from "@/hooks/useDevice";
import Slides from "@/components/onboarding/Slides";
import { TOUR_EVENT } from "@/lib/site";
import { FAKE_SESSION } from "@/lib/dev-session";
import { HANDLE_RULE, handleHint, handleProblem, normaliseHandle } from "@/lib/handle";
import { useHandleCheck } from "@/hooks/useHandleCheck";
import { canShareNatively, copy, haptic, publicUrl, share } from "@/lib/platform";
import { ToastIcon, useToast } from "@/components/ui/Toast";
import Button from "@/components/ui/Button";

/** rackr.club/u/vera, sin el https:// delante: es para leerlo, no para pulsarlo */
const shownUrl = (handle: string) => publicUrl(`/u/${handle}`).replace(/^https?:\/\//, "");

/**
 * First run after signing in: claim a name, and bring your collection with you.
 *
 * Two steps, both skippable in one click, and a last screen that only says
 * what just happened — your page is live, here is its address — with the
 * address ready to copy or share. It closes into the app like the rest did, because nothing here should stand
 * between you and the shelf you were already using.
 *
 * "Have you been through this?" is a fact about the account, so it lives on the
 * account. It used to live in localStorage — which Safari purges after seven
 * days of not visiting, as anti-tracking policy that cannot tell a preference
 * from a tracker. The app therefore asked people their name again every week,
 * and again on every new device. A column answers it once, everywhere.
 */
export default function Onboarding({ onDone }: { onDone?: () => void }) {
  const { user, profile, session } = useSession();
  const { isPhone } = useDevice();
  const supabase = getSupabaseBrowserClient();
  const [step, setStep] = useState<"slides" | "identity" | "library" | "live" | null>(null);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /**
   * The photo Google handed over at sign-in, kept apart from the one in use.
   *
   * Signing up with Google already brings a picture — the trigger copies it —
   * so the question here is not "give us a photo", it is "keep this one, or
   * use another". Holding on to the original is what makes that reversible:
   * upload something, change your mind, and the one you arrived with is still
   * there. Ask people to re-find their own face and most will just leave it.
   */
  const googleAvatar =
    (user?.user_metadata?.avatar_url as string | undefined) ??
    (user?.user_metadata?.picture as string | undefined) ??
    null;
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(0);
  const toast = useToast();
  /** «32 de 100»: una estantería grande tarda, y se tiene que notar que avanza */
  const [uploaded, setUploaded] = useState("");
  // the handle that was saved, for the closing screen
  const [claimed, setClaimed] = useState<string | null>(null);
  const check = useHandleCheck(username, {
    current: profile?.username,
    userId: user?.id,
    // with the fake dev session there is no row to compare against: no asking
    enabled: Boolean(session),
  });

  useEffect(() => {
    // la sesión falsa de desarrollo no tiene fila en profiles: preguntar daba un 400
    if (!user || !profile || !supabase || !session) return;
    let alive = true;
    supabase
      .from("profiles")
      .select("onboarded_at")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        // Only a definite "no" opens the step. A failed read must not put the
        // form in front of someone who already answered it — asking twice is
        // worse than never asking.
        if (!alive || !data || data.onboarded_at) return;
        setUsername(profile.username);
        setDisplayName(profile.displayName);
        setAvatarUrl(profile.avatarUrl ?? googleAvatar);
        setPending(localLibraryMigrated() ? 0 : localLibrarySize());
        // Straight to the name: five slides before you can do anything was a
        // tour of a house you are standing in. They are one tap away in
        // Ajustes («Cómo funciona»), for whoever wants them.
        setStep("identity");
      });
    return () => {
      alive = false;
    };
  }, [user, profile, supabase, session, googleAvatar]);

  // Desarrollo, con la sesión falsa: ?onboarding=1 abre el paso del nombre
  // para poder verlo. Sin sesión real no hay nada que leer ni que guardar.
  useEffect(() => {
    if (!FAKE_SESSION || session || !profile) return;
    if (new URLSearchParams(window.location.search).get("onboarding") !== "1") return;
    const t = setTimeout(() => {
      setUsername(profile.username);
      setDisplayName(profile.displayName);
      setAvatarUrl(profile.avatarUrl ?? null);
      setStep("identity");
    });
    return () => clearTimeout(t);
  }, [session, profile]);

  // the tour, on request (Ajustes → Cómo funciona): the slides alone, and back
  const [touring, setTouring] = useState(false);
  useEffect(() => {
    const open = () => {
      setTouring(true);
      setStep("slides");
    };
    window.addEventListener(TOUR_EVENT, open);
    return () => window.removeEventListener(TOUR_EVENT, open);
  }, []);

  if (!step || !user) return null;

  // Recorded in the background: waiting on a round trip to dismiss a panel you
  // already finished with is the wrong trade, and if the write fails the worst
  // case is being asked once more. No session (the dev preview): nothing to write.
  const record = () => {
    if (!session) return;
    void supabase
      ?.from("profiles")
      .update({ onboarded_at: new Date().toISOString() })
      .eq("id", user.id);
  };

  const close = () => {
    setStep(null);
    onDone?.();
    // the shell hosts this now, so the page underneath re-reads its data
    resetRepository();
  };

  const finish = () => {
    record();
    close();
  };

  // The closing screen is reached only by saving a name: skipping is still
  // one tap to the shelf. Recorded on arrival, so closing the tab here does
  // not mean being asked again.
  const goLive = () => {
    record();
    setStep("live");
  };

  const saveIdentity = async () => {
    const handle = normaliseHandle(username);
    if (!HANDLE_RULE.test(handle)) {
      setError(handleHint(handleProblem(handle)));
      return;
    }
    setBusy(true);
    setError(null);
    // the dev preview has no row to update: pretend it went through
    const { error } = session
      ? await supabase!
          .from("profiles")
          .update({
            username: handle,
            display_name: displayName.trim() || handle,
            avatar_url: avatarUrl,
          })
          .eq("id", user.id)
      : { error: null };
    setBusy(false);
    if (error) {
      // the live check normally gets here first; this is for the race where
      // somebody else took it in between
      setError(
        error.code === "23505" ? "Ese nombre ya está cogido." : "No se ha podido guardar.",
      );
      return;
    }
    haptic("success");
    setClaimed(handle);
    if (pending > 0) setStep("library");
    else goLive();
  };

  const importLibrary = async () => {
    setBusy(true);
    try {
      await migrateLocalLibrary(getRepository(), (done, total) => setUploaded(`${done} de ${total}`));
    } catch {
      // repetir es seguro: lo que ya ha subido no se duplica
      toast.show("No se han subido todos tus discos. Siguen en este aparato: vuelve a probar.", { tone: "error" });
      return;
    } finally {
      setBusy(false);
    }
    goLive();
  };

  const liveUrl = claimed ? publicUrl(`/u/${claimed}`) : "";
  // without a system share sheet «Compartir» would only copy again: one button
  const native = canShareNatively();

  const copyLink = async () => {
    if (await copy(liveUrl)) {
      haptic("success");
      toast.show("Enlace copiado", { media: { icon: ToastIcon.link } });
    } else {
      toast.show("No se ha podido copiar.", { tone: "error" });
    }
  };

  const shareLink = async () => {
    const result = await share({
      title: displayName.trim() || `@${claimed}`,
      text: "Mis discos, en Rackr",
      url: liveUrl,
    });
    if (result === "shared") haptic("success");
    else if (result === "copied") {
      haptic("success");
      toast.show("Enlace copiado", { media: { icon: ToastIcon.link } });
    }
  };

  /**
   * A screen on a phone, a dialog on a desktop.
   *
   * The same 440px box in the middle of a black scrim was the whole of this
   * on both, and on a phone that is a website's idea of a first run: a card
   * floating over a page you cannot reach, with the keyboard swallowing half
   * of it. First launch of an installed app owns the screen. On a desktop it
   * is genuinely a dialog — there is a window behind it that still means
   * something — so there it stays a dialog.
   */
  const deck = step === "slides";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bienvenida"
      className={
        isPhone
          ? "fixed inset-0 z-[70] bg-surface"
          : "fixed inset-0 z-[70] flex items-center justify-center bg-black/70 px-6 backdrop-blur-sm"
      }
    >
      <div
        className={
          isPhone
            ? "h-full"
            : `w-[440px] max-w-full border border-line-overlay bg-surface-raised shadow-overlay ${
                deck ? "h-[620px] max-h-[86vh]" : ""
              }`
        }
      >
        {deck ? (
          <Slides
            revisit={touring}
            onDone={() => {
              if (!touring) return setStep("identity");
              setTouring(false);
              setStep(null);
            }}
          />
        ) : (
        <div className={isPhone ? "flex h-full flex-col" : undefined}>
        <div
          className="flex items-center justify-between border-b border-paper/10 px-6 py-3"
          style={isPhone ? { paddingTop: "calc(var(--safe-top) + 14px)" } : undefined}
        >
          <span className="mono text-micro uppercase tracking-[0.22em] text-paper/50">
            {step === "identity" ? "Tu nombre" : step === "live" ? "Tu página" : "Tu colección"}
          </span>
        </div>

        {step === "identity" ? (
          /**
           * Claiming a name, as a screen rather than as a form.
           *
           * It was a dialog's worth of labels: two hairline fields under two
           * mono captions, a photo tucked beside a paragraph of instructions,
           * and the address you were choosing mentioned in passing above it
           * all. Everything was there and nothing was the subject.
           *
           * The subject is your face and your handle, so those are the screen:
           * the photo big and centred, because the thing somebody wants to
           * press is their own face; the handle in a field with the @ printed
           * inside it, so nobody types one and nobody wonders whether they
           * should; and the address it produces written out underneath as it
           * is typed, because that is what the question is really asking and
           * showing the answer beats describing it.
           */
          <div
            className={`px-6 py-6 ${isPhone ? "scroll-y min-h-0 flex-1 overflow-y-auto" : ""}`}
            style={isPhone ? { paddingBottom: "calc(var(--safe-bottom) + 24px)" } : undefined}
          >
            <div className="flex flex-col items-center text-center">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                aria-label="Cambiar la foto"
                className="pressable relative rounded-full transition hover:opacity-90"
              >
                <Avatar name={displayName || "?"} handle={username} src={avatarUrl} size="lg" />
                <span className="absolute -bottom-1 left-1/2 flex h-7 w-7 -translate-x-1/2 items-center justify-center rounded-full bg-paper text-ink ring-4 ring-surface-raised">
                  <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden>
                    <path d="M2 4.6h2.2L5.2 3h3.6l1 1.6H12v6.2H2z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
                    <circle cx="7" cy="7.6" r="1.9" stroke="currentColor" strokeWidth="1.2" />
                  </svg>
                </span>
              </button>

              <h2 className="mt-6 text-title font-medium leading-tight text-paper">
                ¿Cómo te encuentran?
              </h2>
              <p className="mt-2 text-sub leading-relaxed text-content-muted">
                {avatarUrl && avatarUrl === googleAvatar
                  ? "Tu foto de Google. Puedes dejarla o tocarla para cambiarla."
                  : avatarUrl
                    ? "Toca la foto para cambiarla."
                    : "Sin foto se usan tus iniciales, que también está bien."}
              </p>
              {googleAvatar && avatarUrl !== googleAvatar && (
                <button
                  type="button"
                  onClick={() => setAvatarUrl(googleAvatar)}
                  className="mt-2 text-sub text-content-muted underline-offset-4 transition hover:text-paper hover:underline"
                >
                  Usar la de Google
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
                e.target.value = ""; // so picking the same file twice still fires
                if (!file) return;
                try {
                  setAvatarUrl(await fileToAvatar(file));
                  setError(null);
                } catch (err) {
                  setError(err instanceof Error ? err.message : "No se pudo leer la imagen.");
                }
              }}
            />

            <div className="mt-8">
              <div className="flex items-center gap-1 rounded-control bg-fill-subtle px-4">
                <span className="text-body text-content-faint">@</span>
                <input
                  autoFocus
                  value={username}
                  onChange={(e) => {
                    setUsername(normaliseHandle(e.target.value));
                    setError(null);
                  }}
                  aria-label="Tu usuario"
                  aria-describedby="handle-status"
                  aria-invalid={check.state === "invalid" || check.state === "taken"}
                  placeholder="tu_nombre"
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="username"
                  spellCheck={false}
                  enterKeyHint="next"
                  maxLength={24}
                  className="w-full min-w-0 bg-transparent py-4 text-body text-paper outline-none placeholder:text-content-faint"
                />
              </div>

              {/* The address the name makes, and whether it is yours to take,
                  on one line under the field — answered while typing, not
                  after «Continuar». A fixed height so the form below never
                  jumps as the answer changes. */}
              <div
                id="handle-status"
                aria-live="polite"
                className="mt-2 flex min-h-5 flex-wrap items-center justify-center gap-x-2 gap-y-0.5 px-1 text-center text-caption"
              >
                {check.state === "invalid" ? (
                  <span className="text-content-muted">{check.hint}</span>
                ) : (
                  <>
                    <span className="mono min-w-0 break-all text-content-faint">
                      {shownUrl(check.handle || "tu_nombre")}
                    </span>
                    {check.state === "checking" && (
                      <span className="shrink-0 text-content-faint">Mirando…</span>
                    )}
                    {check.state === "free" && <span className="shrink-0 text-accent">Libre</span>}
                    {check.state === "mine" && (
                      <span className="shrink-0 text-content-muted">Es el tuyo</span>
                    )}
                    {check.state === "taken" && <span className="shrink-0 text-danger">Cogido</span>}
                  </>
                )}
              </div>
              {check.state === "taken" && check.suggestion && (
                <div className="mt-2 flex justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      haptic("tick");
                      setUsername(check.suggestion!);
                      setError(null);
                    }}
                    className="pressable inline-flex h-9 max-w-full items-center gap-1.5 rounded-full bg-fill px-4 text-sub text-paper transition-colors hover:bg-fill-strong"
                  >
                    <span className="text-content-muted">Prueba</span>
                    <span className="mono truncate">@{check.suggestion}</span>
                  </button>
                </div>
              )}

              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                aria-label="Tu nombre visible"
                placeholder="Nombre visible"
                autoComplete="name"
                className="mt-4 w-full rounded-control bg-fill-subtle px-4 py-4 text-body text-paper outline-none placeholder:text-content-faint"
              />
            </div>

            {error && <p className="mt-3 text-center text-sub text-danger">{error}</p>}

            <button
              onClick={saveIdentity}
              disabled={busy || check.blocked}
              className="pressable mt-7 flex h-12 w-full items-center justify-center rounded-full bg-paper text-body font-medium text-ink transition-colors hover:bg-paper/85 disabled:opacity-40"
            >
              {busy ? "Guardando…" : "Continuar"}
            </button>
            <button
              onClick={finish}
              className="pressable mt-3 h-11 w-full text-sub text-content-muted transition hover:text-paper"
            >
              Ahora no
            </button>
          </div>
        ) : step === "live" && claimed ? (
          /**
           * The name is saved, so the page exists: say so, show it, and hand
           * over the address. One screen, nothing to fill in — the two ways to
           * pass it on side by side, and the way into the app where the
           * steps before it put theirs.
           */
          <div
            className={`px-6 py-6 ${isPhone ? "scroll-y flex min-h-0 flex-1 flex-col overflow-y-auto" : ""}`}
            style={isPhone ? { paddingBottom: "calc(var(--safe-bottom) + 24px)" } : undefined}
          >
            <div className={`flex flex-col items-center text-center ${isPhone ? "my-auto" : ""}`}>
              <Avatar name={displayName || claimed} handle={claimed} src={avatarUrl} size="lg" />
              <h2 className="mt-6 text-title font-medium leading-tight text-paper">
                Tu página ya está en el aire
              </h2>
              <p className="mt-2 text-sub leading-relaxed text-content-muted">
                Ahí se ven tus discos y tus racks. Pásasela a quien quieras.
              </p>
              <p className="mono mt-5 w-full select-all break-all rounded-control bg-fill-subtle px-4 py-3 text-sub text-paper">
                {shownUrl(claimed)}
              </p>
              <div className={`mt-3 grid w-full gap-2 ${native ? "grid-cols-2" : "grid-cols-1"}`}>
                <Button variant="secondary" onClick={copyLink}>
                  Copiar enlace
                </Button>
                {native && (
                  <Button variant="secondary" onClick={shareLink}>
                    Compartir
                  </Button>
                )}
              </div>
            </div>
            <button
              onClick={close}
              className="pressable mt-8 flex h-12 w-full shrink-0 items-center justify-center rounded-full bg-paper text-body font-medium text-ink transition-colors hover:bg-paper/85"
            >
              Ir a mi estantería
            </button>
          </div>
        ) : (
          <div
            className={`px-6 py-6 ${isPhone ? "scroll-y min-h-0 flex-1 overflow-y-auto" : ""}`}
            style={isPhone ? { paddingBottom: "calc(var(--safe-bottom) + 24px)" } : undefined}
          >
            <p className="text-heading font-medium leading-tight text-paper">
              Tienes {pending} {pending === 1 ? "disco" : "discos"} en este navegador
            </p>
            <p className="mt-2 text-sub leading-relaxed text-content-muted">
              Los subimos a tu cuenta con sus racks, y así los ves desde cualquier sitio.
              Tu copia local se queda como está.
            </p>
            {/* The same pair of controls as the step before it: one full-width
                capsule for the thing you came to do, one quiet line under it
                for the way past. A screen that ends in a small dark button on
                the left and a small light one on the right is a dialog, and by
                this point nobody is in a dialog. */}
            <button
              onClick={importLibrary}
              disabled={busy}
              className="pressable mt-7 flex h-12 w-full items-center justify-center rounded-full bg-paper text-body font-medium text-ink transition-colors hover:bg-paper/85 disabled:opacity-40"
            >
              {busy ? (uploaded ? `Subiendo ${uploaded}…` : "Subiendo…") : "Subir mi colección"}
            </button>
            <button
              onClick={goLive}
              className="pressable mt-3 h-11 w-full text-sub text-content-muted transition hover:text-paper"
            >
              Empezar de cero
            </button>
          </div>
        )}
        </div>
        )}
      </div>
    </div>
  );
}
