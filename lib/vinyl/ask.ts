import type { Disc, DiscAnswer } from "./find";

/** quien pasa discos deprisa no pregunta por todos, y la pantalla se abre sin nada compitiendo con ella */
const FIRST = 500;
/** tras un fallo: pocas veces y cada vez más separadas */
const AGAIN = [2_000, 6_000, 20_000];

/**
 * Pregunta por el disco mientras siga abierto: si falla, vuelve a probar; si lo
 * que hay no es un vinilo que se pueda dibujar, ahí se queda. Con el catálogo
 * pidiendo un respiro, se espera lo que él diga y algo más, repartido para que
 * no vuelvan todos a la vez. Devuelve cómo dejar de preguntar.
 */
export function askForDisc(ask: () => Promise<DiscAnswer>, onDisc: (disc: Disc) => void): () => void {
  let timer: ReturnType<typeof setTimeout>;
  let alive = true;
  const next = (tries: number, wait: number) => {
    timer = setTimeout(async () => {
      const answer = await ask().catch(() => ({ failed: true }) as const);
      if (!alive) return;
      if ("disc" in answer) {
        if (answer.disc) onDisc(answer.disc);
        return;
      }
      if (tries >= AGAIN.length) return;
      const rest = "wait" in answer && answer.wait ? answer.wait + 500 + Math.random() * 1_500 : 0;
      next(tries + 1, Math.max(AGAIN[tries], rest));
    }, wait);
  };
  next(0, FIRST);
  return () => {
    alive = false;
    clearTimeout(timer);
  };
}
