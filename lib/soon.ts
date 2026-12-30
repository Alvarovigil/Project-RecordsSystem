/**
 * Lo que tarde `p`, o `late` si no ha llegado a los `ms`. Para lo que puede
 * quedarse colgado sin fallar nunca: una imagen, una petición, un worker.
 */
export function soon<T, L>(p: Promise<T>, ms: number, late: L): Promise<T | L> {
  return new Promise((done, fail) => {
    const t = setTimeout(() => done(late), ms);
    p.then(done, fail).finally(() => clearTimeout(t));
  });
}
