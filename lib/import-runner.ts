import { LIBRARY_EVENT } from "@/lib/site";
import type { ImportStatus, LibraryRepository } from "@/lib/data/types";

/**
 * La importación en marcha, fuera de cualquier pantalla.
 *
 * El servidor avanza a trozos, y cada trozo lo pide el navegador. Si lo
 * pidiera la hoja, cerrarla la pararía a medias; aquí sigue mientras Rackr
 * esté abierto, se mire lo que se mire. Al cerrar la app se para sin perder
 * nada: la próxima vez se retoma por donde iba (`lastImport`).
 */
export type RunState = {
  status: ImportStatus | null;
  /** lleva unos intentos sin contestar; sigue probando */
  trouble: boolean;
  /** se ha rendido: hay que decirle que siga */
  halted: boolean;
  /** lo que ha dicho el servidor al pararse, si ha dicho algo */
  why: string | null;
};

const IDLE: RunState = { status: null, trouble: false, halted: false, why: null };
/** intentos seguidos sin respuesta antes de dejar de insistir */
const GIVE_UP = 8;

let state = IDLE;
/** solo el último bucle puede escribir */
let turn = 0;
const listeners = new Set<() => void>();

const set = (next: Partial<RunState>) => {
  state = { ...state, ...next };
  listeners.forEach((fn) => fn());
};

const tellLibrary = () => window.dispatchEvent(new CustomEvent(LIBRARY_EVENT));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const importState = () => state;
export const idleImport = () => IDLE;
export function subscribeImport(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** seguir una importación hasta que acabe; si ya se está siguiendo, nada */
export async function runImport(repo: LibraryRepository, status: ImportStatus) {
  if (state.status?.id === status.id && state.status.state === "running" && !state.halted) return;
  const mine = ++turn;
  set({ status, trouble: false, halted: false, why: null });
  let misses = 0;
  while (state.status?.state === "running") {
    let pause = 0;
    try {
      const next = await repo.stepImport(status.id);
      if (mine !== turn) return;
      misses = 0;
      set({ status: next, trouble: false });
      pause = (next.retryAfter ?? 0) * 1000;
    } catch (e) {
      if (mine !== turn) return;
      // un «no» del servidor no se arregla insistiendo (503: le falta algo por
      // configurar); un corte o un tope, sí
      const code = (e as { status?: number } | null)?.status;
      if (code === 503 || (code && code >= 400 && code < 500 && code !== 408 && code !== 429))
        return set({ halted: true, why: (e as Error).message || null });
      if (++misses >= GIVE_UP) return set({ halted: true });
      if (misses >= 2) set({ trouble: true });
      pause = Math.min(2000 * misses, 15000);
    }
    if (pause) await wait(pause);
    if (mine !== turn) return;
  }
  tellLibrary();
}

/** parar: se queda lo que ya ha entrado */
export async function stopImport(repo: LibraryRepository, id: string) {
  const status = await repo.stopImport(id);
  turn++;
  set({ status, trouble: false, halted: false });
  tellLibrary();
}

export async function undoImport(repo: LibraryRepository, id: string) {
  const result = await repo.undoImport(id);
  turn++;
  if (state.status?.id === id) set({ status: { ...state.status, state: "undone" } });
  tellLibrary();
  return result;
}

/** otra sesión u otro backend: lo de antes no es suyo */
export function forgetImport() {
  turn++;
  set(IDLE);
}
