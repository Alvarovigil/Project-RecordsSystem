import assert from "node:assert/strict";
import { test } from "node:test";
import { Asking, CLIP, MOST } from "./sonando-asking";
import { isSure, Scene } from "./sonando-scene";
import { songsOf } from "./sonando";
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
  /** contestan solo el nombre: ni por dónde va ni lo que dura */
  vague?: boolean;
  /** cuándo pulsan «Analizar canción» */
  presses?: number[];
};

const fresh = () => {
  const asking = new Asking();
  asking.allow();
  return asking;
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

function listen({ pieces, until, outside = () => "song", own = false, hidden = () => false, asking = fresh(), vague = false, presses = [] }: Room) {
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
  const seen: [number, string][] = [];
  /** segundos enseñando otra */
  let stray = 0;
  const others = new Map<number, Vinyl>();
  const vinylOf = (song: number) => (own ? mine : (others.get(song) ?? others.set(song, loose(song)).get(song)!));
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
    if (presses.includes(t)) {
      scene.doubt(t);
      asking.force(t);
    }
    const shown = scene.tick(t, asking);
    const { now: on } = shown;
    const say = on ? `${on.vinyl.id} ${on.vague ? "?" : songsOf(on.vinyl)[on.at].title}${shown.dim ? " tenue" : ""}` : shown.phase;
    if (say !== seen.at(-1)?.[1]) seen.push([Math.round(t), say]);
    if (on && !on.vague && !shown.dim && now && on.vinyl !== vinylOf(now.song)) stray += 0.2;
    asking.sound(Boolean(now), t);
    asking.talking(Boolean(now?.talk) && t - now!.from > 7);
    asking.hidden(hidden(t));
    asking.knows(isSure(shown, learned), t, on ? `${on.vinyl.id}/${on.at}` : "");
    asking.check(scene.stale(t));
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
    const what = asking.answer(f.about, said, t);
    if (said !== "song" && asking.isPressed(f.about) && f.about === asking.now) scene.settle(t);
    if (what !== "show") return;
    const now = pieces.find((p) => t >= p.from && t < p.to);
    if (now?.song !== f.song) wrong++;
    const left = vague ? null : Math.max(15, now ? now.to - t : 0);
    scene.heard(own ? { vinyl: mine, at: f.song, inClip: 15, left } : { vinyl: vinylOf(f.song), at: 0, inClip: 15, left, about: 180, alone: true }, t);
  }
  return { asked: asking.sent, times, crossed, wrong, seen, stray: Math.round(stray) };
}

const HOUR = 3600;
/** una detrás de otra, con `gap` segundos de silencio */
const inARow = (n: number, gap: number, more: Partial<Piece> = {}): Piece[] =>
  Array.from({ length: n }, (_, song) => ({ from: song * (LONG + gap), to: song * (LONG + gap) + LONG, song, ...more }));

test("una hora de un disco propio ya oído entero: ninguna", () => {
  // con la huella entera se reconoce por el principio
  assert.equal(listen({ pieces: inARow(15, 2, { clip: 0 }), until: HOUR, own: true }).asked, 0);
});

/** lo mismo, después de estos segundos de silencio */
const later = (pieces: Piece[], s: number) => pieces.map((p) => ({ ...p, from: p.from + s, to: p.to + s }));

test("se pone un disco propio y se oye una hora: una pregunta en total", () => {
  const { asked, times, stray } = listen({ pieces: later(inARow(15, 2, { clip: 90 }), 8), until: HOUR, own: true });
  assert.deepEqual([asked, times, stray], [1, [21], 0]);
  // aunque solo digan el nombre: cuándo empezó y lo que dura ya se sabe
  assert.equal(listen({ pieces: later(inARow(15, 2, { clip: 90 }), 8), until: HOUR, own: true, vague: true }).asked, 1);
});

test("si ya sonaba al abrir no se sabe si es un disco: dos, y una comprobación", () => {
  const { asked, stray } = listen({ pieces: inARow(15, 2, { clip: 90 }), until: HOUR, own: true });
  assert.deepEqual([asked, stray], [3, 0]);
});

test("una hora de canciones sueltas: una por cada una, y dos comprobaciones de que no se ha saltado", () => {
  for (const gap of [2, 0]) {
    const { asked, crossed, wrong } = listen({ pieces: inARow(15, gap), until: HOUR });
    assert.deepEqual([asked, crossed, wrong], [17, 0, 0], `hueco ${gap}`);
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

test("saltando de canción cada pocos segundos: ninguna; y al quedarse en una, una y su comprobación", () => {
  const jumps = Array.from({ length: 60 }, (_, song) => ({ from: song * 9, to: song * 9 + 7.8, song }));
  assert.equal(listen({ pieces: jumps, until: 540 }).asked, 0);
  assert.equal(listen({ pieces: [...jumps, { from: 541, to: 780, song: 99 }], until: 780 }).asked, 2);
});

test("lo grabado se tira si se calla a mitad, y se empieza de nuevo sin haber gastado", () => {
  const { times, crossed } = listen({ pieces: [{ from: 0, to: 9, song: 0 }, { from: 10.5, to: 200, song: 1 }], until: 110 });
  assert.deepEqual([times, crossed], [[24], 0]);
});

test("con la pantalla tapada no se pregunta; al volver, sí", () => {
  const { times } = listen({ pieces: [{ from: 0, to: 300, song: 0 }], until: 200, hidden: (t) => t < 100 });
  assert.deepEqual(times, [112]);
});

test("en una sesión hay un tope, y si no se puede preguntar no se pregunta más", () => {
  assert.equal(listen({ pieces: inARow(60, 2), until: 60 * 242 }).asked, MOST);
  const asking = fresh();
  asking.stop();
  assert.equal(listen({ pieces: inARow(5, 2), until: 1200, asking }).asked, 0);
});

test("un fallo cuenta como una de las dos", () => {
  assert.equal(listen({ pieces: inARow(1, 0), until: 240, outside: () => "failed" }).asked, 2);
});

test("la respuesta que llega cuando ya suena otra es solo para el historial", () => {
  const asking = fresh();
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
  const asking = fresh();
  asking.sound(true, 0);
  asking.tick(1);
  const { now } = asking;
  asking.tick(1 + CLIP);
  asking.knows(true, 14);
  assert.equal(asking.answer(now, "song", 16), "skip");
});

/* --------------------------------------------------------- caso a caso */
const names = (seen: [number, string][]) => seen.map(([, what]) => what);

test("la misma canción tras una pausa: se atenúa, se comprueba y vuelve, sin vaciar la pantalla", () => {
  const { asked, seen } = listen({ pieces: [{ from: 0, to: 100, song: 0 }, { from: 103, to: 180, song: 0 }], until: 180 });
  assert.equal(asked, 2);
  assert.deepEqual(names(seen), ["listening", "fuera:0 Otra 0", "fuera:0 Otra 0 tenue", "fuera:0 Otra 0"]);
});

test("otra canción tras una pausa: entra en cuanto contestan, sin pasar por el vacío", () => {
  const { asked, seen } = listen({ pieces: [{ from: 0, to: 100, song: 0 }, { from: 103, to: 180, song: 1 }], until: 180 });
  assert.equal(asked, 2);
  assert.deepEqual(names(seen), ["listening", "fuera:0 Otra 0", "fuera:0 Otra 0 tenue", "fuera:1 Otra 1"]);
  assert.ok(seen.at(-1)![0] <= 103 + 17);
});

test("un salto en seco que nadie nota: se descubre a los noventa segundos, con una sola", () => {
  const { asked, times, seen } = listen({ pieces: [{ from: 0, to: 60, song: 0 }, { from: 60, to: 230, song: 1 }], until: 200, vague: true });
  assert.deepEqual([asked, times], [2, [13, 118]]);
  assert.deepEqual(names(seen), ["listening", "fuera:0 Otra 0", "fuera:1 Otra 1"]);
});

test("si no contestan nada, el nombre viejo se va y vuelve «Escuchando»", () => {
  const { asked, seen } = listen({
    pieces: [{ from: 0, to: 100, song: 0 }, { from: 103, to: 300, song: 1 }],
    until: 300,
    outside: (song) => (song ? "none" : "song"),
  });
  assert.equal(asked, 3);
  assert.deepEqual(names(seen), ["listening", "fuera:0 Otra 0", "fuera:0 Otra 0 tenue", "listening"]);
});

test("«Analizar canción» pregunta desde ese momento, aunque ya se hubiera agotado", () => {
  const none = { pieces: [{ from: 0, to: 230, song: 0 }], until: 230, outside: () => "none" as const };
  assert.deepEqual(listen(none).times, [13, 48]);
  // tres veces seguidas es una
  assert.deepEqual(listen({ ...none, presses: [100, 101, 105] }).times, [13, 48, 112]);
});

test("al analizar la que ya se sabe: se atenúa y vuelve; y si no la encuentran, se queda", () => {
  for (const outside of [() => "song" as const, (_: number, nth: number) => (nth === 1 ? ("song" as const) : ("none" as const))]) {
    const { times, seen } = listen({ pieces: [{ from: 0, to: 230, song: 0 }], until: 100, presses: [60], outside });
    assert.deepEqual(times, [13, 72]);
    assert.deepEqual(names(seen), ["listening", "fuera:0 Otra 0", "fuera:0 Otra 0 tenue", "fuera:0 Otra 0"]);
  }
});

test("al analizar en silencio no se gasta: espera a que suene, y si no suena se deja", () => {
  assert.deepEqual(listen({ pieces: [{ from: 30, to: 60, song: 0 }], until: 60, presses: [10] }).times, [42]);
  const asking = fresh();
  asking.force(0);
  asking.tick(29);
  assert.ok(asking.busy);
  asking.tick(31);
  assert.ok(!asking.busy);
});

test("sin poder preguntar fuera, analizar escucha doce segundos aquí y lo dice", () => {
  const asking = new Asking();
  asking.sound(true, 0);
  assert.ok(!asking.missing(20));
  asking.force(5);
  assert.equal(asking.tick(5), "listen");
  assert.ok(!asking.on);
  assert.equal(asking.tick(17), "miss");
  assert.ok(asking.missing(17.2) && !asking.busy);
  assert.equal(asking.sent, 0);
});

test("a los veinticinco segundos sin saberlo se dice, y se calla en cuanto se sabe", () => {
  const asking = new Asking();
  asking.sound(true, 0);
  assert.ok(!asking.missing(24));
  assert.ok(asking.missing(25));
  asking.knows(true, 40);
  assert.ok(!asking.missing(41));
  // y con gente hablando, no
  const other = new Asking();
  other.sound(true, 0);
  other.talking(true);
  assert.ok(!other.missing(60));
});

test("la tarde de la prueba: un disco propio, otro de fuera y vuelta al primero", () => {
  const side = (from: number, first: number, n: number): Piece[] =>
    Array.from({ length: n }, (_, i) => ({ from: from + i * (LONG + 2), to: from + i * (LONG + 2) + LONG, song: first + i, clip: 90 }));
  const a = side(8, 0, 4);
  const { asked, stray } = listen({ pieces: [...a, ...side(1036, 0, 4)], until: 2010, own: true });
  assert.deepEqual([asked, stray], [2, 0]);
});
