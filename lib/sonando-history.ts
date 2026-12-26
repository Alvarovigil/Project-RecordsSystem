import type { Vinyl } from "@/lib/types";

/**
 * Lo que ha ido sonando, por sesiones.
 *
 * Se queda en este dispositivo, aparte para cada cuenta. Una sesión empieza al
 * abrir «Sonando»; si se vuelve antes de media hora, es la misma. Las que no
 * tienen canciones no se guardan.
 */
export type Played = {
  /** cuándo empezó a verse, en milisegundos */
  at: number;
  title: string;
  artist: string;
  album: string;
  cover: string | null;
  /** su disco en la colección, si es uno de los suyos */
  record: string | null;
};
export type Session = { start: number; /** lo último que se supo de ella */ seen: number; songs: Played[] };

const SAME = 30 * 60_000;
/** lo que se guarda: de sobra para meses, y poco más de cien kilobytes */
export const SESSIONS = 40;
export const SONGS = 600;
const KEY = "rackr:sonando:historial:";

const same = (a: Played | undefined, b: Played) => a?.title === b.title && a.artist === b.artist;

/** la sesión que toca al abrir ahora: la última si hace poco, o una nueva */
export function sessionAt(sessions: Session[], now: number): number {
  const last = sessions[0];
  return last && now - last.seen < SAME ? last.start : now;
}

/** apunta una canción en su sitio. Las sesiones van de la última a la primera */
export function withPlayed(sessions: Session[], start: number, song: Played): Session[] {
  const mine = sessions.find((s) => s.start === start) ?? { start, seen: song.at, songs: [] };
  // una respuesta que llega tarde va antes de lo que ya suena
  const i = mine.songs.findIndex((s) => s.at > song.at);
  const at = i < 0 ? mine.songs.length : i;
  if (same(mine.songs[at - 1], song) || same(mine.songs[at], song)) return sessions;
  const now = { ...mine, seen: Math.max(mine.seen, song.at), songs: mine.songs.toSpliced(at, 0, song) };
  let room = SONGS;
  return [now, ...sessions.filter((s) => s.start !== start)]
    .sort((a, b) => b.start - a.start)
    .slice(0, SESSIONS)
    .filter((s) => (room -= s.songs.length) >= 0 || s === now);
}

/** se sigue en ella: que media hora cuente desde que se deja, no desde la última canción */
export const stillIn = (sessions: Session[], start: number, now: number) =>
  sessions.map((s) => (s.start === start ? { ...s, seen: now } : s));

const text = (v: unknown) => typeof v === "string";
export function readHistory(who: string): Session[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY + who) ?? "[]");
    if (!Array.isArray(kept)) return [];
    return kept.filter(
      (s) =>
        Number.isFinite(s?.start) && Number.isFinite(s.seen) && Array.isArray(s.songs) && s.songs.length > 0 &&
        s.songs.every((x: Played) => Number.isFinite(x?.at) && text(x.title) && text(x.artist) && text(x.album)),
    );
  } catch {
    return [];
  }
}
export function writeHistory(who: string, sessions: Session[]) {
  try {
    if (sessions.length === 0) localStorage.removeItem(KEY + who);
    else localStorage.setItem(KEY + who, JSON.stringify(sessions));
  } catch {
    // sin sitio, o en privado: dura lo que la pantalla
  }
}

/**
 * Los discos que se han reconocido fuera, con sus canciones: así la próxima vez
 * los reconoce el oído de aquí. Del último a sonar al primero.
 */
const RECORDS = "rackr:sonando:de-fuera:";
export const MOST_RECORDS = 60;
export function readRecords(who: string): Vinyl[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(RECORDS + who) ?? "[]");
    return Array.isArray(kept) ? kept.filter((v) => text(v?.id) && text(v.title) && text(v.artist) && Array.isArray(v.tracklist) && Array.isArray(v.palette)) : [];
  } catch {
    return [];
  }
}
export function keepRecord(who: string, vinyl: Vinyl) {
  try {
    const all = [vinyl, ...readRecords(who).filter((v) => v.id !== vinyl.id)].slice(0, MOST_RECORDS);
    localStorage.setItem(RECORDS + who, JSON.stringify(all));
  } catch {}
}
export function forgetRecords(who: string) {
  try {
    localStorage.removeItem(RECORDS + who);
  } catch {}
}

const day = (t: number) => new Date(t).setHours(0, 0, 0, 0);
export const hourOf = (t: number) => new Date(t).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
/** «Hoy, 21:40», «Ayer, 19:05», «Viernes 12 de diciembre, 20:00» */
export function dayAndHour(t: number, now: number): string {
  const days = Math.round((day(now) - day(t)) / 86_400_000);
  const named = new Date(t).toLocaleDateString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: new Date(t).getFullYear() === new Date(now).getFullYear() ? undefined : "numeric",
  });
  const which = days === 0 ? "hoy" : days === 1 ? "ayer" : named.replace(",", "");
  return `${which[0].toUpperCase()}${which.slice(1)}, ${hourOf(t)}`;
}
