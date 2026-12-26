import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vinyl } from "@/lib/types";
import { inOrder } from ".";
import { believe, type Heard } from "./follow";
import { downsampler, faster, peaksOf, RATE } from "./print";
import { reachOf } from "./side";
import { COLUMN, Songbook } from "./songbook";

/** azar que siempre sale igual */
function dice(seed: number) {
  let s = seed;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

/** algo parecido a música: notas sueltas, con sus armónicos, sin repetirse */
function tune(seed: number, secs = 30): Float32Array {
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
const noisy = (x: Float32Array, much: number) => {
  const next = dice(99);
  return x.map((v) => v + (next() - 0.5) * much);
};
const book = new Songbook();
for (let i = 0; i < 12; i++) book.add(peaksOf(tune(i + 1)));
const part = (x: Float32Array, from: number, secs = 8) => x.slice(from * RATE, (from + secs) * RATE);

test("reconoce un trozo, y sabe por dónde va, aunque haya ruido", () => {
  const guess = book.ask(noisy(part(tune(5), 11), 0.2));
  assert.equal(guess.song, 4);
  assert.ok(guess.score >= 30, String(guess.score));
  assert.ok(Math.abs(guess.at - 11) < 0.1, String(guess.at));
});

test("con el plato un 1,5 % rápido, también, y dice cuánto", () => {
  const guess = book.ask(faster(part(tune(3), 6, 9), 1.015).slice(0, 8 * RATE));
  assert.equal(guess.song, 2);
  assert.equal(guess.speed, 1.015);
});

test("lo que no está no llega a parecerse", () => {
  for (let i = 0; i < 6; i++) assert.ok(book.ask(part(tune(100 + i), 5)).score < 12);
  assert.equal(new Songbook().ask(part(tune(1), 5)).song, -1);
  assert.equal(book.ask(new Float32Array(8 * RATE)).score, 0);
});

test("de la frecuencia del micro a la de la huella, a pedazos y sin tonos falsos", () => {
  const from = 48_000;
  const wave = (hz: number) => Float32Array.from({ length: from }, (_, i) => Math.sin((2 * Math.PI * hz * i) / from));
  const through = (x: Float32Array) => {
    const down = downsampler(from);
    const out: number[] = [];
    for (let i = 0; i < x.length; i += 4096) out.push(...down(x.slice(i, i + 4096)));
    return out;
  };
  const loud = (x: number[]) => Math.sqrt(x.slice(100, -100).reduce((a, v) => a + v * v, 0) / (x.length - 200));
  const kept = through(wave(1000));
  assert.ok(Math.abs(kept.length - RATE) < 20, String(kept.length));
  assert.ok(Math.abs(loud(kept) - Math.SQRT1_2) < 0.02, String(loud(kept)));
  assert.ok(loud(through(wave(9000))) < 0.02);
});

const heard = (score: number, at: number, when: number, song = 1): Heard => ({ song, score, at, when, speed: 1 });
test("dos escuchas que encajan, o una clarísima; si no, nada", () => {
  assert.equal(believe(null, heard(40, 3, 10)), true);
  assert.equal(believe(null, heard(20, 3, 10)), false);
  assert.equal(believe(heard(14, 1, 8), heard(15, 3, 10)), true);
  // la misma canción, pero por donde no tocaba
  assert.equal(believe(heard(14, 1, 8), heard(15, 9, 10)), false);
  assert.equal(believe(heard(14, 1, 8, 2), heard(15, 3, 10)), false);
  assert.equal(believe(heard(9, 1, 8), heard(10, 3, 10)), false);
  assert.equal(believe(heard(14, 1, 8), heard(15, 23, 30)), false);
});

const songs = (list: [string, number][]) => list.map(([side, length], i) => ({ title: `${i}`, side, nth: 1, of: 1, length }));
test("lo que se sabe de la cara desde que se reconoce una canción", () => {
  const list = songs([["A", 200], ["A", 240], ["A", 180], ["B", 100]]);
  const all = reachOf(list, 0, 10, () => true);
  assert.deepEqual(all, { sure: 20, likely: 62.5, lost: 190 + 45 + 240, side: 20 + 240 + 180 });
  // la segunda no se conoce: se espera también a la tercera
  assert.equal(reachOf(list, 0, 10, (i) => i !== 1).lost, 190 + 45 + 240 + 180);
  // la última de la cara: si se calla después del fragmento, se ha acabado
  assert.deepEqual(reachOf(list, 2, 25, () => true), { sure: 5, likely: 42.5, lost: 155 + 45, side: 5 });
  // sin lista, ni nombre ni final de cara
  assert.deepEqual(reachOf([], 0, 10, () => true), { sure: 20, likely: 20, lost: 1500, side: Infinity });
  assert.ok(reachOf(songs([["A", 0]]), 0, 0, () => true).likely > 60);
});

test("se empieza por el que se ha abierto, luego los que más suenan y los más nuevos", () => {
  const v = (id: string) => ({ id }) as Vinyl;
  const list = ["a", "b", "c", "d"].map(v);
  assert.deepEqual(inOrder(list, list[1], ["a", "zz"]).map((x) => x.id), ["b", "a", "d", "c"]);
});

test("la huella pesa poco", () => {
  const peaks = peaksOf(tune(1));
  assert.ok(peaks.byteLength < 3000);
  assert.ok(COLUMN > 0.023 && COLUMN < 0.024);
});
