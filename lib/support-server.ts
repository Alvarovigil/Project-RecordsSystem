import { SUPPORT_KINDS, SUPPORT_MAX, type SupportContext, type SupportKind } from "@/lib/support";

/** Leer lo que llega a `/api/support`, sin fiarse de ello. */

type Ticket = { kind: SupportKind; message: string };

/** el mensaje listo para guardar, o por qué no vale */
export function readTicket(body: unknown): Ticket | { error: string } {
  const b = body as { kind?: unknown; message?: unknown } | null;
  const kind = SUPPORT_KINDS.find((k) => k === b?.kind);
  if (!kind) return { error: "Elige de qué se trata." };
  // Postgres no guarda el carácter nulo
  const message = typeof b?.message === "string" ? b.message.replaceAll("\0", "").trim() : "";
  if (!message) return { error: "Escribe tu mensaje." };
  // por caracteres, como los cuenta la base: un emoji es uno
  if ([...message].length > SUPPORT_MAX) return { error: "Es demasiado largo: caben 2000 caracteres." };
  return { kind, message };
}

/** secciones cuyo segundo tramo dice algo y es público: qué disco, qué artista, qué perfil */
const TELLING = new Set(["disco", "artista", "u"]);
const PLAIN = /^[\w.~%-]{1,120}$/;

/**
 * La ruta, sin lo que no debe guardarse. Un enlace de compartir lleva su clave
 * dentro y el nombre de un rack puede ser privado: de todo lo que no se conoce
 * queda solo la sección, así que un enlace nuevo no se cuela por olvido.
 */
export function cleanPath(path: unknown): string | undefined {
  if (typeof path !== "string" || !path.startsWith("/")) return undefined;
  const [section, second, ...rest] = path.split(/[?#]/)[0].split("/").filter(Boolean);
  if (!section) return "/";
  if (!/^[a-z-]{1,30}$/.test(section)) return undefined;
  if (!second) return `/${section}`;
  if (!TELLING.has(section) || !PLAIN.test(second)) return `/${section}/…`;
  return `/${section}/${second}${rest.length ? "/…" : ""}`;
}

/** «Safari 19» y «iOS 19.1», y nada más de lo que dice el navegador de sí mismo */
export function readAgent(ua: string): Pick<SupportContext, "browser" | "system"> {
  const first = (names: [string, RegExp][]) => {
    for (const [name, re] of names) {
      const m = re.exec(ua);
      if (m) return [name, m[1]?.replaceAll("_", ".")].filter(Boolean).join(" ");
    }
  };
  return {
    browser: first([
      ["Edge", /Edg(?:A|iOS)?\/(\d+)/],
      ["Opera", /OPR\/(\d+)/],
      ["Samsung Internet", /SamsungBrowser\/(\d+)/],
      ["Firefox", /(?:Firefox|FxiOS)\/(\d+)/],
      ["Chrome", /(?:Chrome|CriOS)\/(\d+)/],
      ["Safari", /Version\/(\d+)[\d.]* .*Safari/],
    ]),
    system: first([
      ["iOS", /(?:iPhone|iPad).*? OS (\d+(?:_\d+)?)/],
      ["Android", /Android (\d+)/],
      ["Windows", /Windows/],
      ["macOS", /Macintosh/],
      ["Linux", /Linux/],
    ]),
  };
}

export function readContext(body: unknown, userAgent: string | null): SupportContext {
  const c = (body as { context?: { path?: unknown; viewport?: unknown } } | null)?.context;
  const all: SupportContext = {
    path: cleanPath(c?.path),
    viewport: typeof c?.viewport === "string" && /^\d{1,5}x\d{1,5}$/.test(c.viewport) ? c.viewport : undefined,
    ...readAgent(userAgent ?? ""),
    version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7),
  };
  // sin los que faltan, para que no viajen como nulos
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v));
}
