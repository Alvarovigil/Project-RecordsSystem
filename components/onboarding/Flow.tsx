"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useBackToClose } from "@/hooks/useBackToClose";
import { useFullLayer } from "@/hooks/useFullLayer";
import { useHandleCheck } from "@/hooks/useHandleCheck";
import { useLibrary } from "@/hooks/useLibrary";
import { useRepository } from "@/hooks/useRepository";
import { useToast } from "@/components/ui/Toast";
import { blockedPeople } from "@/hooks/useSocial";
import { coverFor } from "@/lib/cover";
import { cleanArtist } from "@/lib/artist";
import { handleHint, handleProblem, HANDLE_RULE, normaliseHandle } from "@/lib/handle";
import { haptic } from "@/lib/platform";
import { localLibraryMigrated, localLibrarySize, migrateLocalLibrary } from "@/lib/migrate";
import type { Profile, SuggestedProfile } from "@/lib/data/types";
import type { Vinyl } from "@/lib/types";
import { albumKey, HAD, keyOf, lineIdeas, picksFor } from "@/lib/starter/plan";
import {
  closeStart,
  commitPicks,
  commitRecords,
  patchStart,
  readStart,
  retrySaves,
  savesProgress,
  subscribeStart,
} from "@/lib/starter/save";
import { recordsFor, TASTES } from "@/lib/starter/tastes";
import Frame from "./Frame";
import Hello from "./Hello";
import NameStep, { type Identity } from "./NameStep";
import TasteStep from "./TasteStep";
import RecordStep from "./RecordStep";
import { FavouriteStep, LineStep, type Candidate } from "./AboutSteps";
import PeopleStep from "./PeopleStep";
import ChoiceStep from "./ChoiceStep";
import PageStep from "./PageStep";

/** En orden. Los que no tocan (nada que subir, nadie que proponer) se saltan. */
export const STEPS = [
  "hola",
  "nombre",
  "subir",
  "gustos",
  "tengo",
  "quiero",
  "favoritos",
  "linea",
  "gente",
  "ajustes",
  "pagina",
] as const;
export type Step = (typeof STEPS)[number];
export const isStep = (s: string | null | undefined): s is Step => STEPS.includes(s as Step);

const NO_RECORDS: Vinyl[] = [];

/**
 * La primera vez, paso a paso: quién eres, qué escuchas, qué tienes, qué
 * buscas, con qué te presentas, a quién sigues y quién ve qué.
 *
 * Al acabar, la estantería, los deseos, el perfil y Actividad ya tienen algo
 * dentro. Se guarda en cada paso, así que cerrar a medias no pierde nada: la
 * próxima vez se sigue por donde iba.
 */
export default function Flow({
  profile,
  googleAvatar,
  dry,
  onLater,
  onDone,
}: {
  profile: Profile;
  googleAvatar: string | null;
  /** la vista de prueba: se recorre entera y no se guarda nada */
  dry: boolean;
  onLater: () => void;
  onDone: () => void;
}) {
  const { start, stalled } = useSyncExternalStore(subscribeStart, readStart, readStart);
  const repo = useRepository();
  const lib = useLibrary();
  const toast = useToast();
  useFullLayer(true);

  const [step, setStep] = useState<Step>(isStep(start?.step) ? start.step : "hola");
  const [forward, setForward] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [who, setWho] = useState<Identity>({
    username: profile.username,
    displayName: profile.displayName,
    avatarUrl: profile.avatarUrl ?? googleAvatar,
  });
  const [bio, setBio] = useState(dry ? "" : profile.bio);
  const check = useHandleCheck(who.username, { current: profile.username, userId: profile.id, enabled: !dry });

  /* La biblioteca tal como estaba al llegar a los discos: lo que se va
     guardando ahora entra en ella, y no por eso desaparece de la pantalla. */
  const [had, setHad] = useState<Vinyl[] | null>(null);
  const libraryReady = lib.ready;
  const owned = dry ? NO_RECORDS : lib.owned;
  useEffect(() => {
    if (had || !libraryReady || step === "hola" || step === "nombre" || step === "subir") return;
    const mine = new Set([...(start?.own ?? []), ...(start?.wish ?? [])].map(albumKey));
    setHad(owned.filter((v) => !mine.has(albumKey({ title: v.title, artist: cleanArtist(v.artist) }))));
  }, [had, libraryReady, owned, start, step]);
  const before = had ?? NO_RECORDS;
  const hide = useMemo(
    () => new Set(before.map((v) => albumKey({ title: v.title, artist: cleanArtist(v.artist) }))),
    [before],
  );

  const own = useMemo(() => start?.own ?? [], [start?.own]);
  const wish = useMemo(() => start?.wish ?? [], [start?.wish]);
  const tastes = useMemo(() => start?.tastes ?? [], [start?.tastes]);
  const hideWish = useMemo(() => new Set([...hide, ...own.map(albumKey)]), [hide, own]);

  const candidates: Candidate[] = useMemo(
    () => [
      ...own.map((i) => ({ key: keyOf(i), title: i.title, artist: i.artist, cover: i.cover })),
      ...before.map((v) => ({ key: HAD + v.id, title: v.title, artist: cleanArtist(v.artist), cover: coverFor(v) })),
    ],
    [own, before],
  );
  const picks = picksFor(candidates.map((c) => c.key), start?.picks ?? []);

  // la gente se pide antes de llegar a ella: el paso existe solo si hay alguien
  const [people, setPeople] = useState<SuggestedProfile[] | null>(null);
  const askPeople = step === "favoritos" || step === "linea" || step === "gente";
  useEffect(() => {
    if (!askPeople || people) return;
    let alive = true;
    Promise.all([repo.suggestedProfiles(), blockedPeople(repo)]).then(
      ([all, blocked]) => {
        const gone = new Set(blocked.map((b) => b.id));
        // con discos a la vista: una tarjeta vacía no convence a nadie
        const good = all.filter((p) => !gone.has(p.id));
        if (alive) setPeople([...good].sort((a, b) => Number(b.covers.length > 0) - Number(a.covers.length > 0)).slice(0, 9));
      },
      () => alive && setPeople([]),
    );
    return () => {
      alive = false;
    };
  }, [askPeople, people, repo]);

  const [pending, setPending] = useState(() => (dry || localLibraryMigrated() ? 0 : localLibrarySize()));
  const [uploaded, setUploaded] = useState("");

  const applies = (s: Step) => {
    if (s === "subir") return pending > 0;
    // hasta tres no hay nada que elegir: son esos
    if (s === "favoritos") return candidates.length > 3;
    if (s === "gente") return people === null || people.length > 0;
    return true;
  };
  const go = (to: Step) => {
    setForward(STEPS.indexOf(to) > STEPS.indexOf(step));
    setError(null);
    setStep(to);
    patchStart({ step: to });
    if (dry) {
      const url = new URL(window.location.href);
      url.searchParams.set("onboarding", to);
      window.history.replaceState(window.history.state, "", url);
    }
  };
  const near = (dir: 1 | -1) => {
    let i = STEPS.indexOf(step) + dir;
    while (STEPS[i] && !applies(STEPS[i])) i += dir;
    return STEPS[i];
  };
  const next = () => {
    const to = near(1);
    if (to) go(to);
  };
  const back = () => {
    const to = near(-1);
    if (to) go(to);
  };
  // «atrás» del teléfono es el paso anterior, no salirse de la aplicación
  useBackToClose(true, back);

  // el paso de la gente, si al final no hay nadie, no se queda en blanco
  const skipPeople = step === "gente" && people?.length === 0;
  const nextRef = useRef(next);
  useEffect(() => {
    nextRef.current = next;
  });
  useEffect(() => {
    if (skipPeople) nextRef.current();
  }, [skipPeople]);

  const saveName = async () => {
    const username = normaliseHandle(who.username);
    if (!HANDLE_RULE.test(username)) return setError(handleHint(handleProblem(username)));
    const displayName = who.displayName.trim() || username;
    setBusy(true);
    setError(null);
    try {
      if (!dry) await repo.updateProfile({ username, displayName, avatarUrl: who.avatarUrl });
      setWho({ ...who, username, displayName });
      haptic("success");
      next();
    } catch (e) {
      const taken = e instanceof Error && /duplicate|unique/i.test(e.message);
      setError(taken ? "Ese usuario lo acaba de coger otra persona." : "No se ha podido guardar. Inténtalo otra vez.");
    } finally {
      setBusy(false);
    }
  };
  const saveLine = async () => {
    const line = bio.trim();
    if (!dry && line !== profile.bio) {
      setBusy(true);
      try {
        await repo.updateProfile({ bio: line });
      } catch {
        toast.show("No se ha podido guardar. Inténtalo otra vez.", { tone: "error" });
        return;
      } finally {
        setBusy(false);
      }
    }
    next();
  };
  const upload = async () => {
    setBusy(true);
    try {
      await migrateLocalLibrary(repo, (done, total) => setUploaded(`${done} de ${total}`));
      next();
      setPending(0);
    } catch {
      // repetir es seguro: lo que ya ha subido no se duplica
      toast.show("No se han subido todos tus discos. Siguen en este aparato: vuelve a probar.", { tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  /** los favoritos que quedan al salir de los discos, si no hay que elegirlos */
  const settlePicks = useCallback((keys: string[]) => commitPicks(keys), []);

  const [following, setFollowing] = useState(0);
  const [racks, setRacks] = useState(1);
  const atPage = step === "pagina";
  useEffect(() => {
    if (!atPage) return;
    let alive = true;
    Promise.all([repo.profileStats(profile.id), repo.listsOfProfile(profile.id)]).then(
      ([s, l]) => {
        if (!alive) return;
        setFollowing(dry ? 0 : s.following);
        setRacks(dry ? 0 : l.filter((x) => x.kind !== "collection").length);
      },
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [atPage, repo, profile.id, dry]);

  const finish = () => {
    closeStart();
    onDone();
  };

  const frame = {
    id: step,
    forward,
    // la bienvenida y el final no son camino
    progress: atPage ? undefined : STEPS.indexOf(step) / (STEPS.length - 1),
    onBack: back,
    onLater: atPage ? undefined : onLater,
  };
  const go1 = (some: boolean, onPress: () => void) => ({
    label: some ? "Continuar" : "Ahora no",
    quiet: !some,
    loading: busy,
    onPress,
  });

  switch (step) {
    case "hola":
      return (
        <Hello name={profile.displayName.trim().split(/\s+/)[0] ?? ""} onStart={next} onLater={onLater} />
      );
    case "nombre":
      return (
        <Frame
          {...frame}
          title="¿Cómo te encuentran?"
          note="Tu foto y tu nombre, tal como los verán los demás."
          action={{ label: "Continuar", disabled: check.blocked || busy, loading: busy, onPress: () => void saveName() }}
        >
          <NameStep
            value={who}
            onChange={(p) => setWho((w) => ({ ...w, ...p }))}
            check={check}
            googleAvatar={googleAvatar}
            error={error}
            onError={setError}
          />
        </Frame>
      );
    case "subir":
      return (
        <Frame
          {...frame}
          title={`Tienes ${pending} ${pending === 1 ? "disco" : "discos"} en este aparato`}
          note="Los subimos a tu cuenta con sus racks y los ves desde cualquier sitio."
          action={{
            label: busy ? (uploaded ? `Subiendo ${uploaded}` : "Subiendo") : "Subirlos",
            loading: busy,
            onPress: () => void upload(),
          }}
        >
          {!busy && (
            <button
              type="button"
              onClick={next}
              className="pressable h-11 text-sub text-content-muted transition-colors hover:text-paper"
            >
              Empezar de cero
            </button>
          )}
        </Frame>
      );
    case "gustos":
      return (
        <Frame
          {...frame}
          wide
          title="¿Qué escuchas?"
          note="Toca lo que más suene en casa. Con eso te enseñamos discos que te suenen."
          action={go1(tastes.length > 0, next)}
        >
          <TasteStep chosen={tastes} onChange={(t) => patchStart({ tastes: t })} />
        </Frame>
      );
    case "tengo":
      return (
        <Frame
          {...frame}
          wide
          title="¿Cuáles tienes?"
          note="Toca los que estén en tu estantería. Luego puedes escanear el resto o traerlos de golpe."
          action={{
            ...go1(own.length > 0, () => {
              commitRecords();
              if (candidates.length <= 3) settlePicks(own.map(keyOf).concat(before.map((v) => HAD + v.id)));
              next();
            }),
            ...(own.length ? { label: own.length === 1 ? "Añadir 1 disco" : `Añadir ${own.length} discos` } : {}),
          }}
        >
          <RecordStep key="tengo" tastes={tastes} chosen={own} onChange={(o) => patchStart({ own: o })} hide={hide} />
        </Frame>
      );
    case "quiero":
      return (
        <Frame
          {...frame}
          wide
          title="¿Cuáles te gustaría tener?"
          note="Van a tu lista de deseos, para llevarla encima cuando salgas a buscar."
          action={{
            ...go1(wish.length > 0, () => {
              commitRecords();
              next();
            }),
            ...(wish.length ? { label: wish.length === 1 ? "Apuntar 1 disco" : `Apuntar ${wish.length} discos` } : {}),
          }}
        >
          <RecordStep key="quiero" tastes={tastes} chosen={wish} onChange={(w) => patchStart({ wish: w })} hide={hideWish} />
        </Frame>
      );
    case "favoritos":
      return (
        <Frame
          {...frame}
          wide
          title="Tus tres favoritos"
          note="Lo primero que se ve en tu perfil. El primero manda."
          action={go1(picks.length > 0, () => {
            if (picks.length) settlePicks(picks);
            next();
          })}
        >
          <FavouriteStep records={candidates} chosen={picks} onChange={(p) => patchStart({ picks: p })} />
        </Frame>
      );
    case "linea":
      return (
        <Frame
          {...frame}
          title="Una línea sobre ti"
          note="Para que quien llegue a tu perfil sepa de qué van tus discos."
          action={go1(bio.trim().length > 0, () => void saveLine())}
        >
          <LineStep
            value={bio}
            onChange={setBio}
            ideas={lineIdeas(
              TASTES.filter((t) => tastes.includes(t.key)).map((t) => t.word),
              own,
              wish,
            )}
          />
        </Frame>
      );
    case "gente":
      return (
        <Frame
          {...frame}
          wide
          title="Gente con discos"
          note="Sigue a quien te llame la atención y verás lo que va añadiendo."
          action={{ label: "Continuar", onPress: next }}
        >
          <PeopleStep people={people ?? []} />
        </Frame>
      );
    case "ajustes":
      return (
        <Frame
          {...frame}
          title="Tú decides qué se ve"
          note="Déjalo como te guste. Se cambia cuando quieras."
          action={{ label: "Continuar", onPress: next }}
        >
          <ChoiceStep />
        </Frame>
      );
    case "pagina":
      return (
        <Frame
          {...frame}
          title="Tu página ya está lista"
          note="Así te ve quien entra. Pásasela a quien quieras."
          action={{
            label: "Ir a mi estantería",
            onPress: () => {
              haptic("success");
              finish();
            },
          }}
        >
          <PageStep
            who={who}
            bio={bio.trim()}
            own={own}
            had={before}
            following={following}
            racks={racks}
            picks={picks.slice(0, 3).flatMap((k) => candidates.find((c) => c.key === k) ?? [])}
            saving={{ ...savesProgress(start), stalled }}
            onRetry={retrySaves}
            onLeave={finish}
          />
        </Frame>
      );
  }
}

/** Un recorrido a medio hacer, para abrir la vista de prueba en cualquier paso. */
export function sample(step: Step) {
  const tastes = ["jazz", "soul", "indie"];
  const all = recordsFor(tastes);
  const past = (s: Step) => STEPS.indexOf(step) > STEPS.indexOf(s);
  const own = past("tengo") ? all.slice(0, 7) : [];
  return {
    step,
    tastes: past("gustos") ? tastes : [],
    own,
    wish: past("quiero") ? all.slice(9, 12) : [],
    picks: past("favoritos") ? own.slice(0, 3).map(keyOf) : [],
  };
}
