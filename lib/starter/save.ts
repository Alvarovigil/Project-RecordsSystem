import { getRepository } from "@/lib/data";
import type { Vinyl } from "@/lib/types";
import { LIBRARY_EVENT, START_KEY } from "@/lib/site";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { markOf, newest, nextTask, NO_SAVES, progress, wanting, type Saves, type StartItem, type Task } from "./plan";

/**
 * Lo elegido al llegar se guarda por detrás, mientras se sigue.
 *
 * Traer un disco del catálogo tarda un segundo o dos; con doce, esperar
 * delante de una barra es la mitad del rato de llegada. Aquí se apunta en el
 * aparato lo que se quiere y se va cumpliendo de uno en uno: si se cierra la
 * aplicación a medias, sigue al volver a abrirla.
 */
export type Start = {
  user: string;
  step: string | null;
  /** cuándo se llegó a ese paso */
  at: number;
  tastes: string[];
  own: StartItem[];
  wish: StartItem[];
  picks: string[];
  /** los favoritos sacados del catálogo, se tengan o no */
  loved: StartItem[];
  saves: Saves;
};

export const fresh = (user: string): Start => ({
  user,
  step: null,
  at: 0,
  tastes: [],
  own: [],
  wish: [],
  picks: [],
  loved: [],
  saves: NO_SAVES,
});

let start: Start | null = null;
/** la vista de prueba: hace como que guarda */
let pretend = false;
let running = false;
let stalled = false;
let snapshot: { start: Start | null; stalled: boolean } = { start: null, stalled: false };
const listeners = new Set<() => void>();

const emit = () => {
  snapshot = { start, stalled };
  listeners.forEach((fn) => fn());
};
export const subscribeStart = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export const readStart = () => snapshot;

function write(next: Start) {
  start = next;
  if (!pretend)
    try {
      localStorage.setItem(START_KEY, JSON.stringify(next));
    } catch {
      /* sin almacén se guarda igual, pero solo mientras esté abierta */
    }
  emit();
}

/** Lo que quedó a medias de esta persona en este aparato, o nada empezado. */
export function openStart(user: string, dry = false): Start {
  if (start?.user === user && pretend === dry) return start;
  pretend = dry;
  let kept: Start | null = null;
  if (!dry)
    try {
      kept = JSON.parse(localStorage.getItem(START_KEY) ?? "null");
    } catch {
      /* ilegible: se empieza de nuevo */
    }
  start = kept?.user === user ? { ...fresh(user), ...kept } : fresh(user);
  emit();
  return start;
}

export const patchStart = (p: Partial<Omit<Start, "user" | "saves">>) => {
  if (!start) return;
  write({ ...start, ...p, ...(p.step ? { at: Date.now() } : null) });
  if (p.step) void tellAccount();
};

/**
 * El paso, también en la cuenta.
 *
 * Lo del aparato no basta: se pierde al salir de la sesión, Safari lo borra a
 * la semana, y en otro móvil no está. Si no se puede apuntar no pasa nada: se
 * apunta con el paso siguiente.
 */
let telling = false;
async function tellAccount() {
  const auth = getSupabaseBrowserClient()?.auth;
  if (telling || pretend || !auth) return;
  telling = true;
  try {
    for (let told = 0; start?.step && start.at !== told; ) {
      const { user, step, tastes, at } = start;
      told = at;
      const { data } = await auth.getSession();
      if (data.session?.user.id !== user) return;
      const { error } = await auth.updateUser({ data: { onboarding: { step, tastes, at } } });
      if (error) return;
    }
  } catch {
    /* sin red: con el siguiente */
  } finally {
    telling = false;
  }
}

/** Antes de abrir: si en otro aparato se llegó más lejos, se sigue desde ahí. */
export async function catchUp(user: string) {
  openStart(user);
  const auth = getSupabaseBrowserClient()?.auth;
  try {
    const got = await auth?.getUser();
    if (got?.data.user?.id === user && start?.user === user)
      write(newest(start, markOf(got.data.user.user_metadata?.onboarding)));
  } catch {
    /* sin respuesta: lo de este aparato */
  }
}

const patchSaves = (p: Partial<Saves>) => {
  if (start) write({ ...start, saves: { ...start.saves, ...p } });
};

/** Lo de ahora va en serio: a guardar. */
export function commitRecords() {
  if (!start) return;
  write({ ...start, saves: wanting(start.saves, start.own, start.wish, start.loved) });
  void run();
}
export function commitPicks(keys: string[]) {
  if (!start) return;
  // sin ninguno no hay nada que guardar, salvo que antes los hubiera
  const picks = keys.length || start.saves.picks ? keys : null;
  const want = wanting(start.saves, start.own, start.wish, start.loved);
  write({ ...start, saves: { ...want, picks, picksSaved: false } });
  void run();
}
export function retrySaves() {
  void run();
  emit();
}

/** Terminado del todo: no queda nada que recordar en este aparato. */
export function closeStart() {
  patchStart({ step: null });
  if (!running) forgetIfDone();
}
function forgetIfDone() {
  if (!start || start.step || nextTask(start.saves)) return;
  start = null;
  if (!pretend)
    try {
      localStorage.removeItem(START_KEY);
    } catch {
      /* no estaba */
    }
  emit();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** el catálogo pide esperar: no es un fallo */
class Wait extends Error {
  constructor(readonly ms: number) {
    super("wait");
  }
}

async function run() {
  if (running || !start) return;
  running = true;
  stalled = false;
  const who = start.user;
  let fails = 0;
  let sinceTold = 0;
  const tell = () => {
    sinceTold = 0;
    if (!pretend) window.dispatchEvent(new CustomEvent(LIBRARY_EVENT));
  };
  try {
    for (;;) {
      // otra persona ha entrado en este aparato: lo de antes no es suyo
      if (!start || start.user !== who) return;
      const task = nextTask(start.saves);
      if (!task) break;
      try {
        await perform(task);
        fails = 0;
        // la estantería de detrás se va llenando, sin releerla por cada disco
        if (++sinceTold >= 4) tell();
      } catch (e) {
        if (e instanceof Wait) await sleep(e.ms);
        else if (++fails >= 3) {
          stalled = true;
          break;
        } else await sleep(1500 * fails);
      }
    }
    if (sinceTold) tell();
  } finally {
    running = false;
    emit();
    if (!stalled) forgetIfDone();
  }
}

let lists: { user: string; own: string; wish: string } | null = null;
async function shelves(user: string) {
  if (lists?.user === user) return lists;
  const all = await getRepository().listLists();
  const own = all.find((l) => l.kind === "collection" && !l.sharedBy);
  const wish = all.find((l) => l.kind === "wishlist" && !l.sharedBy);
  if (!own || !wish) throw new Error("sin estanterías todavía");
  return (lists = { user, own: own.id, wish: wish.id });
}

async function perform(task: Task) {
  const user = start!.user;
  if (pretend) {
    await sleep(task.kind === "add" ? 700 : 150);
    return settle(task, task.kind === "add" ? `prueba-${task.key}` : "");
  }
  const repo = getRepository();
  if (task.kind === "picks") {
    await repo.setPicks(task.slugs);
    return settle(task, "");
  }
  const at = await shelves(user);
  if (task.kind === "remove") {
    if (task.shelf !== "pick") await repo.removeFromList(at[task.shelf], task.slug);
    return settle(task, "");
  }
  let slug = task.slug;
  if (slug) {
    if (task.shelf !== "pick") await repo.addToList(at[task.shelf], slug);
    for (const other of ["own", "wish"] as const) if (other !== task.shelf) await repo.removeFromList(at[other], slug);
  } else {
    const vinyl = await fetchRecord(task.item);
    if (!vinyl) return patchSaves({ dropped: [...start!.saves.dropped, task.key] });
    await repo.upsertRelease(vinyl);
    if (task.shelf !== "pick") await repo.addToList(at[task.shelf], vinyl.id);
    slug = vinyl.id;
  }
  // entre medias ha podido entrar otra persona
  if (start?.user === user) settle(task, slug);
}

function settle(task: Task, slug: string) {
  if (!start) return;
  if (task.kind === "picks") return patchSaves({ picksSaved: true });
  const { [task.key]: _, ...rest } = start.saves.saved;
  patchSaves({ saved: task.kind === "remove" ? rest : { ...rest, [task.key]: { slug, shelf: task.shelf } } });
}

/** el disco entero, desde el catálogo; null si no es un vinilo */
async function fetchRecord(item: StartItem): Promise<Vinyl | null> {
  const r = await fetch("/api/discogs/release", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ releaseId: item.id, isMaster: item.isMaster }),
  });
  const data = await r.json().catch(() => ({}));
  if (r.status === 429) throw new Wait(1000 * Math.min(90, Number(data.retryAfter) || 30));
  if (r.status === 422 || r.status === 404) return null;
  if (!data.vinyl) throw new Error("sin respuesta del catálogo");
  return data.vinyl;
}

/** Al abrir la aplicación: si algo quedó sin guardar, se termina. */
export function resumeSaves(user: string) {
  const s = openStart(user);
  if (nextTask(s.saves)) retrySaves();
}

export const savesProgress = (s: Start | null) => (s ? progress(s.saves) : { total: 0, done: 0 });
