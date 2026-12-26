/**
 * Cuándo preguntar qué canción suena.
 *
 * Cada pregunta cuesta dinero y esta pantalla se deja horas puesta, así que no
 * se pregunta en bucle: una vez al empezar a sonar algo, y otra cuando la
 * canción ya tendría que haber acabado. Si no se reconoce, cada vez se espera
 * más. Nunca en silencio ni con la pestaña escondida.
 *
 * Los tiempos, en segundos de un reloj que solo avanza.
 */
export type Plan = {
  /** cuándo toca; null si no hay nada que esperar */
  due: number | null;
  /** antes de esto, no, aunque empiece otra cosa */
  notBefore: number;
  /** se ha llegado al tope: hasta entonces, nada */
  barred: number;
  /** seguidas sin reconocer */
  misses: number;
  /** la misma canción otra vez, seguidas: ya ha dado de sí lo que dice durar */
  repeats: number;
  /** la última reconocida */
  song: string | null;
};

export const START: Plan = { due: null, notBefore: 0, barred: 0, misses: 0, repeats: 0, song: null };

/** los primeros segundos de una canción suelen ser los más flojos */
const SETTLE = 2;
/** entre dos preguntas, siempre */
const GAP = 15;
/** una canción que se funde con la siguiente acaba un poco después */
const MARGIN = 6;
/** de esta no se sabe lo que dura */
const UNKNOWN_LENGTH = 120;
const BACKOFF = [20, 45, 90, 180, 300, 600];

/** un silencio así es otro rato: lo que se haya fallado antes ya no cuenta tanto */
const ANOTHER = 60;

/** ha empezado a sonar algo después de `quiet` segundos callado */
export function started(plan: Plan, now: number, quiet = 0): Plan {
  const fresh = quiet >= ANOTHER;
  const misses = fresh ? Math.min(plan.misses, 2) : plan.misses;
  const notBefore = fresh ? Math.min(plan.notBefore, now + 20) : plan.notBefore;
  return { ...plan, misses, notBefore, due: Math.max(now + SETTLE, notBefore) };
}

/** ¿se pregunta ahora? */
export const wants = (plan: Plan, now: number, { playing, hidden }: { playing: boolean; hidden: boolean }) =>
  playing && !hidden && plan.due !== null && now >= Math.max(plan.due, plan.notBefore, plan.barred);

/** ha contestado: una canción, o null si no la conoce */
export function answered(
  plan: Plan,
  now: number,
  song: { title: string; artist: string; at: number; length: number | null } | null,
): Plan {
  if (!song) {
    const misses = plan.misses + 1;
    const wait = BACKOFF[Math.min(misses, BACKOFF.length) - 1];
    return { ...plan, misses, due: now + wait, notBefore: now + wait };
  }
  const name = `${song.artist}\n${song.title}`;
  const repeats = name === plan.song ? plan.repeats + 1 : 0;
  const left = song.length ? Math.max(0, song.length - song.at) + MARGIN : UNKNOWN_LENGTH;
  // la misma, y dice que ya se acaba: una versión más larga; no se insiste
  const wait = repeats > 0 && left < 60 ? Math.max(left, 30 * 2 ** Math.min(repeats, 4)) : left;
  return { ...plan, due: now + Math.max(GAP, wait), notBefore: now + GAP, misses: 0, repeats, song: name };
}

/** no se ha podido preguntar; `retryAfter`, si lo dice quien contesta */
export function failed(plan: Plan, now: number, retryAfter: number | null = null): Plan {
  const next = answered(plan, now, null);
  if (!retryAfter) return next;
  const barred = now + retryAfter;
  return { ...next, due: Math.max(next.due!, barred), barred };
}

/** lo ha dicho la persona: se le hace caso hasta que acabe la canción */
export const told = (plan: Plan, now: number, length: number): Plan => {
  const due = now + Math.max(GAP, length || UNKNOWN_LENGTH);
  return { ...START, barred: plan.barred, due, notBefore: Math.min(due, now + 60), song: plan.song };
};
