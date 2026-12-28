"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { useBackToClose } from "@/hooks/useBackToClose";
import { useFullLayer } from "@/hooks/useFullLayer";
import { useHandleCheck } from "@/hooks/useHandleCheck";
import { useLibrary } from "@/hooks/useLibrary";
import { useRepository } from "@/hooks/useRepository";
import Button from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { blockedPeople } from "@/hooks/useSocial";
import { coverFor } from "@/lib/cover";
import { cleanArtist } from "@/lib/artist";
import { handleCandidates, handleFrom } from "@/lib/handle";
import { haptic } from "@/lib/platform";
import { localLibraryMigrated, localLibrarySize, migrateLocalLibrary } from "@/lib/migrate";
import type { Profile, SuggestedProfile } from "@/lib/data/types";
import type { Vinyl } from "@/lib/types";
import { albumKey, HAD, keyOf, picksFor } from "@/lib/starter/plan";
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
import { faceOf, recordsFor, TASTES, wall } from "@/lib/starter/tastes";
import Frame, { bandOf, LEAVE, type Page } from "./Frame";
import Stage, { fetchCover, type Piece, type Scene } from "./Stage";
import NameStep, { type Identity } from "./NameStep";
import TasteStep from "./TasteStep";
import RecordStep from "./RecordStep";
import { FavouriteStep, type Candidate } from "./AboutSteps";
import PeopleStep from "./PeopleStep";
import ChoiceStep from "./ChoiceStep";
import Ambient from "./Ambient";
import Finale from "./Finale";
import PageStep from "./PageStep";

const cover = (r: { key: string; title: string; artist: string; cover: string | null }): Piece => ({
  key: r.key,
  src: r.cover,
  title: r.title,
  artist: r.artist,
});
/** discos conocidos para lo que aún no se ha elegido: nunca se enseña un hueco vacío */
const examples = (n: number, skip: Piece[] = [], dim = true): Piece[] =>
  wall()
    .slice(1)
    .map((r) => ({ ...cover({ ...r, key: keyOf(r) }), dim }))
    .filter((e) => !skip.some((p) => p.key === e.key || p.src === e.src))
    .slice(0, Math.max(0, n));

/** los siete de la bienvenida: a cada turno cambia uno, y nunca el de al lado del anterior */
const hello = (turn: number): Piece[] => {
  const all = wall();
  return Array.from({ length: 7 }, (_, slot) => {
    const r = all[(slot + 7 * Math.floor((turn + 6 - ((slot * 3) % 7)) / 7)) % all.length];
    return cover({ ...r, key: `${slot}:${keyOf(r)}` });
  });
};

/** En orden. Los que no tocan (nada que subir, nadie que proponer) se saltan. */
export const STEPS = [
  "hola",
  "nombre",
  "subir",
  "gustos",
  "discos",
  "favoritos",
  "gente",
  "ajustes",
  "pagina",
] as const;
export type Step = (typeof STEPS)[number];
/** cómo se llama cada paso en los puntos de arriba */
const LABEL: Record<Step, string> = {
  hola: "Bienvenida",
  nombre: "Tu nombre",
  subir: "Tus discos de este aparato",
  gustos: "Tus gustos",
  discos: "Tus discos",
  favoritos: "Tus favoritos",
  gente: "A quién seguir",
  ajustes: "Privacidad",
  pagina: "Tu perfil",
};
export const isStep = (s: string | null | undefined): s is Step => STEPS.includes(s as Step);

const NO_RECORDS: Vinyl[] = [];

/**
 * La primera vez, paso a paso: quién eres, qué escuchas, qué tienes y qué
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
  onArrive,
  onDone,
}: {
  profile: Profile;
  googleAvatar: string | null;
  /** la vista de prueba: se recorre entera y no se guarda nada */
  dry: boolean;
  /** terminado: a preparar lo que se va a ver debajo mientras dura la despedida */
  onArrive: () => void;
  onDone: () => void;
}) {
  const { start, stalled } = useSyncExternalStore(subscribeStart, readStart, readStart);
  const repo = useRepository();
  const lib = useLibrary();
  const toast = useToast();
  useFullLayer(true);

  const [step, setStep] = useState<Step>(isStep(start?.step) ? start.step : (start?.step as string) === "linea" ? "ajustes" : "hola");
  /** hasta dónde se ha llegado: a lo ya visto se vuelve de un toque */
  const [reached, setReached] = useState(() => (dry ? STEPS.length - 1 : STEPS.indexOf(step)));
  const [ending, setEnding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* Hasta que no se dice, no se sabe: el nombre de la cuenta de Google y el
     usuario que pone el sistema no son una respuesta, y no se dan por buenos. */
  const [who, setWho] = useState<Identity>(() => {
    const told = step !== "hola" && step !== "nombre";
    return {
      username: told ? profile.username : "",
      displayName: told ? profile.displayName : "",
      avatarUrl: profile.avatarUrl ?? googleAvatar,
    };
  });
  /** la dirección es el nombre: no se escribe aparte */
  const tell = (p: Partial<Identity>) =>
    setWho((w) => ({
      ...w,
      ...p,
      ...(p.displayName !== undefined ? { username: handleFrom(p.displayName) || profile.username } : null),
    }));
  const check = useHandleCheck(who.username, { current: profile.username, userId: profile.id, enabled: !dry });
  // cogida: se pasa a la primera libre, y si no hay ninguna, a la que ya tiene la cuenta
  if (check.state === "taken") setWho({ ...who, username: check.suggestion ?? profile.username });
  const nameless = !who.displayName.trim() || check.blocked;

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
  const askPeople = step === "favoritos" || step === "gente";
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
    setError(null);
    setStep(to);
    setReached((n) => Math.max(n, STEPS.indexOf(to)));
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
  const back = () => {
    const to = near(-1);
    if (to) go(to);
  };
  // «atrás» del teléfono es el paso anterior, no salirse de la aplicación
  useBackToClose(true, () => !ending && back());

  // el paso de la gente, si al final no hay nadie, no se queda en blanco
  const skipPeople = step === "gente" && people?.length === 0;
  const skipRef = useRef(() => {});
  useEffect(() => {
    skipRef.current = () => {
      const to = near(1);
      if (to) go(to);
    };
  });
  useEffect(() => {
    if (skipPeople) skipRef.current();
  }, [skipPeople]);

  const saveName = async (to: Step) => {
    if (nameless) return;
    const displayName = who.displayName.trim();
    setBusy(true);
    setError(null);
    // si alguien coge la dirección justo ahora, se prueba la siguiente: no es asunto de quien llega
    const tries = [who.username, ...handleCandidates(who.username), profile.username];
    try {
      let username = who.username;
      if (!dry)
        for (const [i, candidate] of tries.entries()) {
          try {
            await repo.updateProfile({ username: candidate, displayName, avatarUrl: who.avatarUrl });
            username = candidate;
            break;
          } catch (e) {
            const taken = e instanceof Error && /duplicate|unique/i.test(e.message);
            if (!taken || i === tries.length - 1) throw e;
          }
        }
      setWho({ ...who, username, displayName });
      haptic("success");
      go(to);
    } catch {
      setError("No se ha podido guardar. Inténtalo otra vez.");
    } finally {
      setBusy(false);
    }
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

  /**
   * Seguir: lo que deja hecho cada paso, y al siguiente.
   *
   * Lo mismo con el botón que con los puntos: saltar hacia delante no puede
   * ser la manera de perder lo que se acaba de elegir.
   */
  const advance = (to: Step) => {
    if (busy) return;
    if (step === "nombre") return void saveName(to);
    if (step === "discos") {
      commitRecords();
      // hasta tres no hay nada que elegir: son esos
      if (candidates.length <= 3) commitPicks(candidates.map((c) => c.key));
    }
    if (step === "favoritos" && picks.length) commitPicks(picks);
    go(to);
  };
  const next = () => {
    const to = near(1);
    if (to) advance(to);
  };

  const [following, setFollowing] = useState(0);
  const atPage = step === "pagina";
  useEffect(() => {
    if (!atPage) return;
    let alive = true;
    repo.profileStats(profile.id).then(
      (st) => alive && setFollowing(dry ? 0 : st.following),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [atPage, repo, profile.id, dry]);

  const hole = useMotionValue(0);
  const mask = useTransform(hole, (r) =>
    r ? `radial-gradient(circle at 50% var(--eye), transparent ${r}px, #000 ${r * 1.15 + 4}px)` : "none",
  );
  const finish = () => {
    if (ending) return;
    setEnding(true);
    onArrive();
  };

  // en la bienvenida cambia un disco cada vez, por turnos
  const still = useReducedMotion();
  const [turn, setTurn] = useState(0);
  const idle = step === "hola" && !still;
  useEffect(() => {
    if (!idle) return;
    const t = setInterval(() => setTurn((n) => n + 1), 1900);
    return () => clearInterval(t);
  }, [idle]);
  // la siguiente, bajada mientras se mira esta: así no entra a oscuras
  useEffect(() => {
    if (idle) for (const p of hello(turn + 1)) fetchCover(p.src);
  }, [idle, turn]);
  const [shelfOpen, setShelfOpen] = useState(true);

  // las portadas de los gustos, bajadas de antes: al tocar uno, su disco ya está
  const atHello = step === "hola";
  useEffect(() => {
    if (!atHello) return;
    const t = setTimeout(() => {
      for (const { key } of TASTES) fetchCover(faceOf(key)?.cover);
    }, 1500);
    return () => clearTimeout(t);
  }, [atHello]);

  const you = { name: who.displayName, handle: who.username, photo: who.avatarUrl };
  const three = picks.slice(0, 3).flatMap((k) => candidates.find((c) => c.key === k) ?? []);
  const sceneOf = (): Omit<Scene, "id"> => {
    // todo al montón: de ahí sale el vinilo del final
    if (ending) return { layout: "page", pieces: [] };
    switch (step) {
      case "hola": {
        return { layout: "ring", from: "place", pieces: hello(turn) };
      }
      case "nombre":
      case "subir":
        return { layout: "you", pieces: [{ key: "you", kind: "you" }], who: you };
      case "gustos": {
        const faces = tastes
          .slice(-7)
          .reverse()
          .flatMap((k) => {
            const r = faceOf(k);
            return r ? [cover({ ...r, key: k })] : [];
          });
        const last = faces[0];
        return {
          layout: "collage",
          // antes de elegir, de ejemplo; después se apagan y van dejando el sitio
          pieces: [...faces, ...examples(5 - faces.length, faces, faces.length > 0)],
          caption: last ? { title: last.title!, artist: last.artist } : null,
        };
      }
      case "discos": {
        const all = [
          ...own.map((r) => cover({ ...r, key: keyOf(r) })),
          ...wish.map((r) => ({ ...cover({ ...r, key: keyOf(r) }), dim: true })),
        ].slice(-16);
        const said = [
          own.length && `${own.length} ${own.length === 1 ? "disco" : "discos"}`,
          wish.length && `${wish.length} ${wish.length === 1 ? "deseo" : "deseos"}`,
        ].filter(Boolean);
        return {
          layout: "grid",
          from: "left",
          pieces: all.length ? all : examples(6),
          caption: { title: said.join(" · ") || "Aquí irán tus discos" },
        };
      }
      case "favoritos": {
        // lo que falta, con los suyos sin elegir, apagados
        const mine = [
          ...three.map(cover),
          ...candidates.filter((c) => !three.includes(c)).map((c) => ({ ...cover(c), dim: true })),
        ].slice(0, 3);
        return {
          layout: "trio",
          pieces: [...mine, ...examples(3 - mine.length, mine)],
        };
      }
      case "gente": {
        const seen = [...new Set((people ?? []).flatMap((p) => p.covers.slice(0, 2)))].slice(0, 7);
        return { layout: "collage", pieces: seen.length ? seen.map((src) => ({ key: src, src })) : examples(5, [], false) };
      }
      case "ajustes":
        return {
          layout: "sleeve",
          pieces: [
            { key: "vinilo", kind: "you" },
            three[0] ? cover(three[0]) : cover({ ...wall()[0], key: "funda" }),
          ],
          who: you,
          out: shelfOpen,
        };
      case "pagina": {
        const rest = candidates.filter((c) => !three.includes(c));
        const all = [...three, ...rest].slice(0, 5).map(cover);
        return { layout: "page", pieces: [{ key: "you", kind: "you" }, ...(all.length ? all : examples(3))], who: you };
      }
    }
  };

  const at = STEPS.indexOf(step);
  const step1 = (some: boolean, count?: number) => ({
    label: some ? "Continuar" : "Saltar",
    count,
    quiet: !some,
    loading: busy,
    onPress: next,
  });

  const pageOf = (which: Step): Omit<Page, "id"> => {
    switch (which) {
      case "hola": {
        return {
          title: "Te damos la bienvenida",
          note: "Tu estantería, lista en dos minutos.",
          button: "always",
          band: "44dvh",
          bandLow: "34dvh",
          action: { label: "Empezar", onPress: next },
        };
      }
      case "nombre":
        return {
          title: "¿Cómo te llamas?",
          action: { label: "Continuar", disabled: nameless || busy, loading: busy, onPress: next },
          children: (
            <NameStep
              value={who}
              onChange={tell}
              googleAvatar={googleAvatar}
              error={error}
              onError={setError}
            />
          ),
        };
      case "subir":
        return {
          title: `Tienes ${pending} ${pending === 1 ? "disco" : "discos"} en este aparato`,
          note: "Súbelos a tu cuenta y los verás en cualquier sitio.",
          action: {
            label: busy ? (uploaded ? `Subiendo ${uploaded}` : "Subiendo") : "Subirlos",
            loading: busy,
            onPress: () => void upload(),
          },
          children: !busy && (
            <Button variant="ghost" onClick={next}>
              Empezar de cero
            </Button>
          ),
        };
      case "gustos":
        return {
          wide: true,
          title: "¿Qué escuchas?",
          note: "Elige todo lo que te guste.",
          band: "19dvh",
          action: step1(tastes.length > 0, tastes.length),
          children: <TasteStep chosen={tastes} onChange={(t) => patchStart({ tastes: t })} />,
        };
      case "discos":
        return {
          wide: true,
          title: "¿Qué discos tienes?",
          note: "Búscalos, o toca los que reconozcas.",
          button: "never",
          action: step1(own.length + wish.length > 0, own.length + wish.length),
          children: <RecordStep tastes={tastes} own={own} wish={wish} onChange={patchStart} hide={hide} />,
        };
      case "favoritos":
        return {
          title: "Tus tres favoritos",
          note: "Lo primero que se ve en tu perfil.",
          button: candidates.length > 15 ? "never" : "wide",
          action: step1(picks.length > 0, picks.length),
          children: <FavouriteStep records={candidates} chosen={picks} onChange={(p) => patchStart({ picks: p })} />,
        };
      case "gente":
        return {
          wide: true,
          title: "¿A quién quieres seguir?",
          note: "Verás los discos que añadan.",
          button: "never",
          action: { label: "Continuar", onPress: next },
          children: <PeopleStep people={people ?? []} />,
        };
      case "ajustes":
        return {
          title: "Tú decides",
          note: "Se cambia cuando quieras.",
          band: "20dvh",
          action: { label: "Continuar", onPress: next },
          children: <ChoiceStep onShelf={setShelfOpen} />,
        };
      case "pagina":
        return {
          title: "Tu perfil está listo",
          band: "24dvh",
          bandLow: "24dvh",
          action: {
            label: "Ver mi estantería",
            onPress: finish,
          },
          children: (
            <PageStep
              who={who}
              owned={own.length + before.length}
              wished={wish.length}
              following={following}
              saving={{ ...savesProgress(start), stalled }}
              onRetry={retrySaves}
            />
          ),
        };
    }
  };

  /* El paso que se lee va un momento por detrás: se va el de antes y entra este.
     Con un reloj, y no esperando a que acabe su animación: si algo de dentro no
     terminaba de irse, el siguiente no llegaba nunca. */
  const [shown, setShown] = useState(step);
  useEffect(() => {
    if (shown === step) return;
    const t = setTimeout(() => setShown(step), LEAVE);
    return () => clearTimeout(t);
  }, [shown, step]);

  const scene = sceneOf();
  // manda lo último que se ha elegido; sin nada, la primera de las conocidas
  const lead = [...scene.pieces].reverse().find((p) => p.src && !p.dim) ?? scene.pieces.find((p) => p.src);
  // en la bienvenida las fundas van cambiando solas; el aire no
  const tint = ending || step === "gente" ? candidates[0]?.cover : atHello ? null : lead?.src;
  const now = pageOf(step);
  const page = pageOf(shown);
  const total = own.length + before.length;
  const first = who.displayName.trim().split(/\s+/)[0];
  return (
    <motion.div
      className={`absolute inset-0 bg-surface [--eye:40%] ${ending ? "pointer-events-auto" : ""}`}
      style={{ maskImage: mask, WebkitMaskImage: mask }}
    >
    <Ambient src={tint ?? wall()[0].cover} />
    <Frame
      page={{ ...page, id: shown }}
      leaving={shown !== step || ending}
      gone={ending}
      // el sitio lo cambia con lo que se lee: antes empujaba lo que se estaba yendo
      foot={{ button: page.button, action: now.action }}
      stage={(className) => <Stage scene={{ ...scene, id: ending ? "fin" : step }} className={className} style={bandOf(now)} />}
      steps={
        atHello
          ? undefined
          : STEPS.filter((x) => x !== "hola" && (x === step || applies(x))).map((x) => {
              const i = STEPS.indexOf(x);
              const open = i <= reached && x !== step && !busy && !(i > at && step === "nombre" && nameless);
              return { label: LABEL[x], current: x === step, go: open ? () => (i > at ? advance(x) : go(x)) : undefined };
            })
      }
      onBack={atHello ? undefined : back}
    />
      {ending && (
        <Finale
          who={you}
          title={first ? `Todo listo, ${first}` : "Todo listo"}
          note={total ? `${total} ${total === 1 ? "disco" : "discos"} en tu estantería` : "Tu estantería te espera"}
          hole={hole}
          onEnd={() => {
            closeStart();
            onDone();
          }}
        />
      )}
    </motion.div>
  );
}

/** Un recorrido a medio hacer, para abrir la vista de prueba en cualquier paso. */
export function sample(step: Step) {
  const tastes = ["jazz", "soul", "indie"];
  const all = recordsFor(tastes);
  const past = (s: Step) => STEPS.indexOf(step) > STEPS.indexOf(s);
  const own = past("discos") ? all.slice(0, 9) : [];
  return {
    step,
    tastes: past("gustos") ? tastes : [],
    own,
    wish: past("discos") ? all.slice(9, 12) : [],
    picks: past("favoritos") ? own.slice(0, 3).map(keyOf) : [],
  };
}
