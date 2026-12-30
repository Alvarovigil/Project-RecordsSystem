import { after } from "next/server";

/**
 * Algo que se hace cuando la respuesta ya ha salido. Si falla, se apunta y ya
 * está: nadie lo espera. Fuera de una petición (en las pruebas) se hace sin más.
 */
export function later(work: () => Promise<unknown>) {
  const run = () => work().catch((e) => console.error("[después]", e instanceof Error ? e.message : e));
  try {
    after(run);
  } catch {
    void run();
  }
}
