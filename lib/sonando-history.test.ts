import assert from "node:assert/strict";
import { test } from "node:test";
import { dayAndHour, SESSIONS, sessionAt, SONGS, stillIn, withPlayed, type Played, type Session } from "./sonando-history";

const MIN = 60_000;
const T = new Date(2026, 11, 26, 21, 0).getTime();
const song = (title: string, at: number): Played => ({ at, title, artist: "Alguien", album: "Disco", cover: null, record: null });
const titles = (s: Session) => s.songs.map((x) => x.title).join("");

test("al volver antes de media hora es la misma sesión; después, otra", () => {
  const kept = withPlayed([], T, song("a", T));
  assert.equal(sessionAt(kept, T + 29 * MIN), T);
  assert.equal(sessionAt(kept, T + 31 * MIN), T + 31 * MIN);
  // cuenta desde que se deja, no desde la última canción
  assert.equal(sessionAt(stillIn(kept, T, T + 50 * MIN), T + 70 * MIN), T);
  assert.equal(sessionAt([], T), T);
});

test("sin repetir la misma dos veces seguidas, pero sí si ha sonado otra en medio", () => {
  let all: Session[] = [];
  for (const [i, t] of ["a", "a", "b", "a"].entries()) all = withPlayed(all, T, song(t, T + i * MIN));
  assert.equal(titles(all[0]), "aba");
});

test("una respuesta que llega tarde ocupa su sitio, y no se repite", () => {
  let all = withPlayed([], T, song("a", T));
  all = withPlayed(all, T, song("c", T + 8 * MIN));
  all = withPlayed(all, T, song("b", T + 4 * MIN));
  assert.equal(titles(all[0]), "abc");
  assert.equal(titles(withPlayed(all, T, song("c", T + 6 * MIN))[0]), "abc");
});

test("la última sesión va arriba, y las más viejas se van cuando no caben", () => {
  let all: Session[] = [];
  for (let i = 0; i < SESSIONS + 5; i++) all = withPlayed(all, T + i * 60 * MIN, song("a", T + i * 60 * MIN));
  assert.equal(all.length, SESSIONS);
  assert.equal(all[0].start, T + (SESSIONS + 4) * 60 * MIN);
  const long = { start: T - 1, seen: T, songs: Array.from({ length: SONGS }, (_, i) => song(String(i), T + i)) };
  const kept = withPlayed([long], T, song("a", T));
  assert.deepEqual(kept.map((s) => s.start), [T]);
});

test("el día y la hora, como se dicen", () => {
  assert.equal(dayAndHour(T, T), "Hoy, 21:00");
  assert.equal(dayAndHour(T - 24 * 60 * MIN, T), "Ayer, 21:00");
  assert.equal(dayAndHour(new Date(2026, 11, 17, 9, 5).getTime(), T), "Jueves 17 de diciembre, 09:05");
  assert.match(dayAndHour(new Date(2025, 0, 3, 9, 5).getTime(), T), /^Viernes 3 de enero de 2025, 09:05$/);
});
