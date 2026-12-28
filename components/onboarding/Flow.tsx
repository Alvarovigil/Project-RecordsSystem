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
import { haptic } from "@/lib/platform";
import { localLibraryMigrated, localLibrarySize, migrateLocalLibrary } from "@/lib/migrate";
import type { Profile, SuggestedProfile } from "@/lib/data/types";
import type { Vinyl } from "@/lib/types";
import { albumKey, HAD, keyOf } from "@/lib/starter/plan";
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
import { mix, type Slot } from "@/lib/starter/shelf";
import { faceOf, recordsFor, TASTES, wall } from "@/lib/starter/tastes";
import Frame, { bandOf, LEAVE, type Page } from "./Frame";
import { fetchShelf } from "./ShelfPreview";
import Stage, { fetchCover, type Piece, type Scene } from "./Stage";
import NameStep, { type Identity } from "./NameStep";
import TasteStep from "./TasteStep";
import RecordStep from "./RecordStep";
import { FavouriteStep, type Candidate } from "./AboutSteps";
import PeopleStep from "./PeopleStep";
import ChoiceStep from "./ChoiceStep";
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
      // sin nombre completo se guarda el apodo: no es uno que haya escrito
      displayName: told && profile.displayName !== profile.username ? profile.displayName : "",
      avatarUrl: profile.avatarUrl ?? googleAvatar,
    };
  });
  const tell = (p: Partial<Identity>) => setWho((w) => ({ ...w, ...p }));
  const check = useHandleCheck(who.username, { current: profile.username, userId: profile.id, enabled: !dry });
  const nameless = check.blocked;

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
  const chosen = useMemo(() => [...wish, ...own], [wish, own]);
  const tastes = useMemo(() => start?.tastes ?? [], [start?.tastes]);
  // los discos de cada gusto, en su sitio: al tocar otro solo cambia lo que toca
  const [mixed, setMixed] = useState<{ of: string[]; slots: Slot[] }>({ of: [], slots: [] });
  if (mixed.of !== tastes) setMixed({ of: tastes, slots: mix(mixed.slots, tastes, (t) => recordsFor([t])) });

  const candidates: Candidate[] = useMemo(
    () => [
      ...own.map((i) => ({ key: keyOf(i), title: i.title, artist: i.artist, cover: i.cover })),
      ...before.map((v) => ({ key: HAD + v.id, title: v.title, artist: cleanArtist(v.artist), cover: coverFor(v) })),
    ],
    [own, before],
  );
  /** ya se sabe qué discos había; hasta entonces no se da por quitado ninguno */
  const known = dry || had !== null;
  const three = (start?.picks ?? []).flatMap((k) => candidates.find((c) => c.key === k) ?? []).slice(0, 3);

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
    // de lo que se tiene; mientras no se sabe si ya había discos, se espera
    if (s === "favoritos") return candidates.length > 0 || !known;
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

  // un paso que al final no toca no se queda en blanco: nadie a quien seguir, o
  // seguir en otro aparato, donde no hay nada que subir
  const skip = !applies(step);
  const skipRef = useRef(() => {});
  useEffect(() => {
    skipRef.current = () => {
      const to = near(1);
      if (to) go(to);
    };
  });
  useEffect(() => {
    if (skip) skipRef.current();
  }, [skip]);

  const saveName = async (to: Step) => {
    if (nameless) return;
    const displayName = who.displayName.trim();
    setBusy(true);
    setError(null);
    try {
      // en el resto de la aplicación siempre hay un nombre que leer: si no lo dice, el apodo
      if (!dry)
        await repo.updateProfile({
          username: who.username,
          displayName: displayName || who.username,
          avatarUrl: who.avatarUrl,
        });
      setWho({ ...who, displayName });
      haptic("success");
      go(to);
    } catch (e) {
      const taken = e instanceof Error && /duplicate|unique/i.test(e.message);
      setError(taken ? "Alguien acaba de coger ese apodo. Prueba con otro." : "No se ha podido guardar. Inténtalo otra vez.");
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
    const chosenPicks = start?.picks ?? [];
    const picks = known ? three.map((c) => c.key) : chosenPicks;
    if (step === "discos") {
      // si se ha vuelto atrás y se ha quitado un favorito, fuera también de ahí
      if (chosenPicks.length > picks.length) {
        patchStart({ picks });
        commitPicks(picks);
      } else commitRecords();
    }
    if (step === "favoritos") commitPicks(picks);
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

  const beforeShelf = step === "gustos";
  useEffect(() => {
    if (beforeShelf && window.matchMedia("(min-width: 1024px)").matches) fetchShelf();
  }, [beforeShelf]);

  const you = { name: who.username, handle: who.username, photo: who.avatarUrl };
  const sceneOf = (): Omit<Scene, "id"> => {
    // todo al montón: de ahí sale el vinilo del final
    if (ending) return { layout: "page", pieces: [] };
    switch (step) {
      case "hola": {
        return { layout: "ring", from: "place", pieces: hello(turn), shelf: { loop: wall() } };
      }
      case "nombre":
      case "subir":
        return { layout: "you", pieces: [{ key: "you", kind: "you" }], who: you };
      case "gustos": {
        const mine = mixed.slots.map((s) => cover({ ...s.item, key: keyOf(s.item) }));
        const top = mine[0];
        return {
          layout: "collage",
          from: "swap",
          // antes de elegir, unos que conoce todo el mundo
          pieces: top ? mine : examples(7, [], false),
          caption: top ? { title: top.title!, artist: top.artist } : null,
        };
      }
      case "discos": {
        const all = [
          ...own.map((r) => cover({ ...r, key: keyOf(r) })),
          ...wish.map((r) => ({ ...cover({ ...r, key: keyOf(r) }), dim: true })),
        ].slice(-16);
        return {
          layout: "grid",
          from: "left",
          pieces: all,
          shelf: { mine: chosen },
          caption: null,
        };
      }
      case "favoritos": {
        // el perfil de verdad, con los tres en su sitio
        const mine = three.map(cover);
        return {
          layout: "trio",
          pieces: [...mine, ...examples(3 - mine.length, mine)],
          who: { ...you, name: who.displayName.trim() || who.username },
          profile: true,
          caption: null,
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
  const total = own.length + before.length;
  /** `later`: lo que se puede rellenar otro día sin perder nada */
  const step1 = (some: boolean, count?: number, later = false) => ({
    label: some ? "Continuar" : later ? "Más tarde" : "Saltar",
    count,
    quiet: !some,
    loading: busy,
    onPress: next,
  });

  const pageOf = (which: Step): Omit<Page, "id"> => {
    switch (which) {
      case "hola": {
        return {
          logo: true,
          title: "Te damos la bienvenida",
          button: "always",
          band: "46dvh",
          bandLow: "26dvh",
          action: { label: "Empezar", onPress: next },
        };
      }
      case "nombre":
        return {
          airy: true,
          title: "¿Cómo te llamas?",
          band: "30dvh",
          bandLow: "26dvh",
          action: { label: "Continuar", disabled: nameless || busy, loading: busy, onPress: next },
          children: (
            <NameStep
              value={who}
              check={check}
              onChange={tell}
              onSubmit={() => !busy && next()}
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
          airy: true,
          title: "¿Qué escuchas?",
          note: "Elige todo lo que te guste.",
          band: "20dvh",
          action: step1(tastes.length > 0, tastes.length),
          children: <TasteStep chosen={tastes} onChange={(t) => patchStart({ tastes: t })} />,
        };
      case "discos":
        return {
          wide: true,
          title: "¿Qué discos tienes o quieres?",
          note: "Toca + si ya lo tienes y el corazón si lo quieres.",
          action: step1(own.length + wish.length > 0, own.length + wish.length, true),
          children: <RecordStep tastes={tastes} own={own} wish={wish} onChange={patchStart} hide={hide} />,
        };
      case "favoritos":
        return {
          wide: true,
          title: "Tus tres favoritos",
          note: "De los que tienes, los que más te representan. Es lo primero que se ve en tu perfil.",
          action: step1(three.length > 0, three.length, true),
          children: <FavouriteStep records={candidates} chosen={three} onChange={patchStart} />,
        };
      case "gente":
        return {
          wide: true,
          title: "¿A quién quieres seguir?",
          note: "Verás los discos que añadan.",
          airy: true,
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
          note: [
            total && `${total} ${total === 1 ? "disco" : "discos"}`,
            wish.length && `${wish.length} ${wish.length === 1 ? "deseo" : "deseos"}`,
            following && `${following} siguiendo`,
          ]
            .filter(Boolean)
            .join(" · "),
          band: "24dvh",
          bandLow: "24dvh",
          action: {
            label: "Ver mi estantería",
            onPress: finish,
          },
          children: (
            <PageStep
              who={who}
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
  // los favoritos se cuentan hasta saber si hay discos: el camino no cambia de largo al tocar el primero
  const unsure = (x: Step) => x === "favoritos" && at < STEPS.indexOf("favoritos");
  const path = STEPS.filter((x) => x !== "hola" && (x === step || unsure(x) || applies(x)));
  const now = pageOf(step);
  const page = pageOf(shown);
  const first = who.displayName.trim().split(/\s+/)[0] || who.username;
  return (
    <motion.div
      className={`absolute inset-0 bg-surface [--eye:40%] ${ending ? "pointer-events-auto" : ""}`}
      style={{ maskImage: mask, WebkitMaskImage: mask }}
    >
    <Frame
      page={{ ...page, id: shown }}
      leaving={shown !== step || ending}
      gone={ending}
      // el sitio lo cambia con lo que se lee: antes empujaba lo que se estaba yendo
      foot={{ button: page.button, action: now.action, band: now.band, bandLow: now.bandLow }}
      stage={(className) => <Stage scene={{ ...scene, id: ending ? "fin" : step }} className={className} style={bandOf(now)} />}
      steps={atHello ? undefined : { at: path.indexOf(step) + 1, of: path.length }}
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
