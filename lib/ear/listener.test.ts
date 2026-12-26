import assert from "node:assert/strict";
import { test } from "node:test";
import { Hush } from "./hush";
import { Listener, type Event } from "./listener";
import { peaksOf, RATE } from "./print";
import { Thread } from "./thread";

/** azar que siempre sale igual */
function dice(seed: number) {
  let s = seed;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
/** algo parecido a música: notas sueltas, con sus armónicos, sin repetirse */
function tune(seed: number, secs: number): Float32Array {
  const next = dice(seed);
  const x = new Float32Array(secs * RATE);
  for (let at = 0; at < x.length; at += Math.round((0.08 + next() * 0.12) * RATE)) {
    const pitch = 90 * 2 ** (next() * 4.5);
    const long = Math.round((0.15 + next() * 0.4) * RATE);
    for (let i = 0; i < long && at + i < x.length; i++)
      for (let k = 1; k <= 3; k++)
        x[at + i] += ((Math.sin((2 * Math.PI * pitch * k * i) / RATE) / k) * Math.exp((-4 * i) / long)) / 6;
  }
  return x;
}
/** la sala y la aguja, que nunca se callan del todo */
const hiss = dice(7);
const room = (secs: number, much = 0.003) => Float32Array.from({ length: secs * RATE }, () => (hiss() - 0.5) * much);
const join = (...parts: Float32Array[]) => {
  const all = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return all.map((v) => v + (hiss() - 0.5) * 0.003);
};
function listen(l: { hear: (x: Float32Array) => void }, x: Float32Array, events: [number, Event][], clock: { t: number }) {
  for (let i = 0; i < x.length; i += 1024) {
    clock.t += 1024 / RATE;
    l.hear(x.slice(i, i + 1024));
  }
  return events.splice(0);
}
const one = tune(1, 60);
const two = tune(2, 60);
const clip = (x: Float32Array) => peaksOf(x.slice(20 * RATE, 50 * RATE));
function ears() {
  const events: [number, Event][] = [];
  const clock = { t: 0 };
  const l = new Listener((e) => events.push([clock.t, e]));
  l.learn("uno", clip(one), 60);
  l.learn("dos", clip(two), 60);
  return { l, play: (...parts: Float32Array[]) => ((clock.t = 0), listen(l, join(...parts), events, clock)) };
}
const when = (events: [number, Event][], kind: Event["kind"], song?: string) =>
  events.find(([, e]) => e.kind === kind && (!song || ("song" in e && e.song === song)))?.[0] ?? Infinity;

test("el ruido de la sala no es música, ni al abrir ni entre dos canciones", () => {
  const hush = new Hush();
  // se oye de sobra, pero no tiene forma
  hush.push(room(5, 0.012));
  assert.equal(hush.music, 0);
  hush.push(join(tune(3, 10)));
  assert.ok(hush.music > 8, String(hush.music));
  hush.push(room(2));
  assert.ok(hush.quiet > 1, String(hush.quiet));
});

test("el hilo encaja con la misma canción en su sitio, y con otra no", () => {
  const thread = new Thread(clip(one));
  assert.ok(thread.check(one.slice(30 * RATE, 34 * RATE), 14, 1).score > 15);
  assert.ok(thread.check(two.slice(30 * RATE, 34 * RATE), 14, 1).score < 4);
});

test("al cambiar en seco, enseguida deja de estar seguro y dice la nueva", () => {
  const { play } = ears();
  const before = play(one.slice(20 * RATE, 35 * RATE));
  assert.ok(when(before, "heard", "uno") < 9);
  const after = play(two.slice(22 * RATE, 40 * RATE));
  assert.ok(Math.min(when(after, "doubt"), when(after, "heard", "dos")) < 7);
  assert.ok(when(after, "heard", "dos") < 11, String(when(after, "heard", "dos")));
});

test("una pausa se nota, y al seguir donde estaba la vuelve a decir", () => {
  const { play } = ears();
  play(one.slice(20 * RATE, 32 * RATE));
  assert.ok(when(play(room(10)), "quiet") < 1.2);
  const back = play(one.slice(32 * RATE, 42 * RATE));
  assert.ok(when(back, "music") < 1);
  assert.ok(when(back, "heard", "uno") < 7);
});

test("la que oye entera, la aprende, y la próxima vez la sabe por el principio", () => {
  const { l, play } = ears();
  const learnt = play(room(2), one, room(3)).find(([, e]) => e.kind === "whole")?.[1];
  assert.ok(learnt?.kind === "whole");
  assert.equal(learnt.song, "uno");
  assert.ok(Math.abs(learnt.whole.length - 60) < 1.5, String(learnt.whole.length));
  assert.ok(Math.abs(learnt.whole.clipAt - 20) < 1, String(learnt.whole.clipAt));
  l.learnWhole("uno", learnt.whole);
  // el fragmento empieza en el segundo 20
  assert.ok(when(play(one), "heard", "uno") < 12);
});

test("media canción no se aprende", () => {
  const { play } = ears();
  assert.equal(when(play(room(2), one.slice(0, 45 * RATE), room(3)), "whole"), Infinity);
});

test("a comprobarla de nuevo, no vale lo que ya se había oído", () => {
  const { l, play } = ears();
  play(one.slice(20 * RATE, 35 * RATE));
  l.again();
  // sigue siendo ella: lo dice, pero con cuatro segundos nuevos
  const same = when(play(one.slice(35 * RATE, 43 * RATE)), "heard", "uno");
  assert.ok(same > 3.9 && same < 6, String(same));
  l.again();
  // y si justo ha cambiado, la vieja ya no se confirma
  const other = play(two.slice(22 * RATE, 40 * RATE));
  assert.equal(when(other, "heard", "uno"), Infinity);
  assert.ok(when(other, "heard", "dos") < 9, String(when(other, "heard", "dos")));
});
