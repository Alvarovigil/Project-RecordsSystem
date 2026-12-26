import assert from "node:assert/strict";
import { test } from "node:test";
import { Asking, CLIP, MOST } from "./sonando-asking";
import { isSure, Scene } from "./sonando-scene";
import type { Vinyl } from "./types";

/*
 * Horas enteras de escucha, con la escena de verdad y un «fuera» de mentira: lo
 * que se comprueba es cuántas preguntas salen.
 */

/** qué suena desde un segundo dado. `clip`, cuándo pasa el trozo que conoce el oído de aquí */
type Piece = { from: number; to: number; song: number; talk?: boolean; clip?: number };
type Room = {
  pieces: Piece[];
  until: number;
  /** lo que contestan fuera */
  outside?: (song: number, nth: number) => "song" | "none" | "failed";
  /** la canción es de un disco de la colección, y va con las demás */
  own?: boolean;
  hidden?: (t: number) => boolean;
  asking?: Asking;
};

const LONG = 240;
const album = (n: number): Vinyl =>
  ({
    id: "mio",
    title: "Mío",
    artist: "Alguien",
    tracklist: Array.from({ length: n }, (_, i) => ({ position: `A${i + 1}`, title: `Canción ${i}`, duration: "4:00" })),
  }) as Vinyl;
const loose = (song: number) => ({ ...album(1), id: `fuera:${song}`, tracklist: [{ position: "", title: `Otra ${song}`, duration: "4:00" }] }) as Vinyl;

function listen({ pieces, until, outside = () => "song", own = false, hidden = () => false, asking = new Asking() }: Room) {
  const mine = album(20);
  const learned = (v: Vinyl) => v === mine;
  const scene = new Scene(learned);
  const times: number[] = [];
  let recording: { about: Asking["now"]; from: number; song: number } | null = null;
  const flying: { at: number; about: Asking["now"]; song: number; from: number }[] = [];
  const nth = new Map<number, number>();
  /** una grabación que cruza de una canción a otra y sale */
  let crossed = 0;
  let wrong = 0;
  const heard = new Set<number>();
  for (let i = 0; i <= until * 5; i++) {
    const t = i / 5;
    const now = pieces.find((p) => t >= p.from && t < p.to);
    scene.sound(Boolean(now), t);
    // el oído de aquí, al pasar por el trozo que conoce
    if (now?.clip !== undefined && !heard.has(now.song) && t >= now.from + now.clip + 5) {
      heard.add(now.song);
      scene.heard({ vinyl: mine, at: now.song, inClip: 5, left: null }, t);
    }
    for (const f of flying.splice(0).filter((f) => f.at > t || (reply(f, t), false))) flying.push(f);
    const shown = scene.tick(t);
    asking.sound(Boolean(now), t);
    asking.talking(Boolean(now?.talk) && t - now!.from > 7);
    asking.hidden(hidden(t));
    asking.knows(isSure(shown, learned), t);
    const before = asking.sent;
    const next = asking.tick(t);
    if (recording && asking.sent > before) {
      times.push(Math.round(t));
      if (now?.song !== recording.song) crossed++;
      flying.push({ at: t + 3, ...recording });
      recording = null;
    }
    if (next === "listen") recording = { about: asking.now, from: t, song: now!.song };
    if (next === "drop") recording = null;
  }
  function reply(f: (typeof flying)[number], t: number) {
    const n = (nth.get(f.song) ?? 0) + 1;
    nth.set(f.song, n);
    const said = outside(f.song, n);
    if (asking.answer(f.about, said, t) !== "show") return;
    const now = pieces.find((p) => t >= p.from && t < p.to);
    if (now?.song !== f.song) wrong++;
    const left = Math.max(15, now ? now.to - t : 0);
    scene.heard(own ? { vinyl: mine, at: f.song, inClip: 15, left } : { vinyl: loose(f.song), at: 0, inClip: 15, left, alone: true }, t);
  }
  return { asked: asking.sent, times, crossed, wrong };
}

const HOUR = 3600;
/** una detrás de otra, con `gap` segundos de silencio */
const inARow = (n: number, gap: number, more: Partial<Piece> = {}): Piece[] =>
  Array.from({ length: n }, (_, song) => ({ from: song * (LONG + gap), to: song * (LONG + gap) + LONG, song, ...more }));

test("una hora de un disco propio ya oído entero: ninguna", () => {
  // con la huella entera se reconoce por el principio
  assert.equal(listen({ pieces: inARow(15, 2, { clip: 0 }), until: HOUR, own: true }).asked, 0);
});

test("la primera vez que se pone un disco propio: dos, y con ellas ya se sigue la cara", () => {
  // solo se conoce un trozo de en medio, y a los trece segundos aún no ha pasado;
  // con dos seguidas en su orden, la tercera se da por ese disco hasta que se reconozca
  assert.equal(listen({ pieces: inARow(15, 2, { clip: 90 }), until: HOUR, own: true }).asked, 2);
});

test("una hora de música ajena: una por canción, con hueco o sin él", () => {
  for (const gap of [2, 0]) {
    const { asked, crossed, wrong } = listen({ pieces: inARow(15, gap), until: HOUR });
    assert.deepEqual([asked, crossed, wrong], [15, 0, 0], `hueco ${gap}`);
  }
});

test("una hora de música que nadie conoce: dos por canción al principio, y luego se espacia", () => {
  const { asked, times } = listen({ pieces: inARow(15, 2), until: HOUR, outside: () => "none" });
  assert.equal(asked, 12);
  // la segunda, entre 30 y 40 segundos después de empezar la canción
  assert.deepEqual(times.slice(0, 6), [13, 48, 255, 290, 497, 532]);
  assert.ok(times.slice(6).every((t, i, all) => i === 0 || t - all[i - 1] >= 240), String(times));
});

test("una hora de conversación: ninguna", () => {
  const talk = Array.from({ length: 300 }, (_, song) => ({ from: song * 12, to: song * 12 + 10.5, song, talk: true }));
  assert.equal(listen({ pieces: talk, until: HOUR }).asked, 0);
  assert.equal(listen({ pieces: [{ from: 0, to: HOUR, song: 0, talk: true }], until: HOUR }).asked, 0);
});

test("una hora de silencio: ninguna", () => {
  assert.equal(listen({ pieces: [], until: HOUR }).asked, 0);
});

test("saltando de canción cada pocos segundos: ninguna; y al quedarse en una, una", () => {
  const jumps = Array.from({ length: 60 }, (_, song) => ({ from: song * 9, to: song * 9 + 7.8, song }));
  assert.equal(listen({ pieces: jumps, until: 540 }).asked, 0);
  assert.equal(listen({ pieces: [...jumps, { from: 541, to: 780, song: 99 }], until: 780 }).asked, 1);
});

test("lo grabado se tira si se calla a mitad, y se empieza de nuevo sin haber gastado", () => {
  const { times, crossed } = listen({ pieces: [{ from: 0, to: 9, song: 0 }, { from: 10.5, to: 200, song: 1 }], until: 200 });
  assert.deepEqual([times, crossed], [[24], 0]);
});

test("con la pantalla tapada no se pregunta; al volver, sí", () => {
  const { times } = listen({ pieces: [{ from: 0, to: 300, song: 0 }], until: 300, hidden: (t) => t < 100 });
  assert.deepEqual(times, [112]);
});

test("en una sesión hay un tope, y si no se puede preguntar no se pregunta más", () => {
  assert.equal(listen({ pieces: inARow(60, 2), until: 60 * 242 }).asked, MOST);
  const asking = new Asking();
  asking.stop();
  assert.equal(listen({ pieces: inARow(5, 2), until: 1200, asking }).asked, 0);
});

test("un fallo cuenta como una de las dos", () => {
  assert.equal(listen({ pieces: inARow(1, 0), until: 240, outside: () => "failed" }).asked, 2);
});

test("la respuesta que llega cuando ya suena otra es solo para el historial", () => {
  const asking = new Asking();
  asking.sound(true, 0);
  asking.tick(1);
  const first = asking.now;
  asking.tick(1 + CLIP);
  asking.sound(false, 14);
  asking.tick(15.5);
  asking.sound(true, 16);
  assert.equal(asking.answer(first, "song", 17), "late");
  // y la de ahora sigue pudiendo preguntarse
  assert.equal(asking.tick(17), "listen");
});

test("si el oído de aquí llega antes, la respuesta sobra", () => {
  const asking = new Asking();
  asking.sound(true, 0);
  asking.tick(1);
  const { now } = asking;
  asking.tick(1 + CLIP);
  asking.knows(true, 14);
  assert.equal(asking.answer(now, "song", 16), "skip");
});
