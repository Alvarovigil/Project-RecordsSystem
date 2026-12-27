import assert from "node:assert/strict";
import { test } from "node:test";
import { glide, glideMs, NEARLY, nearestSpot } from "./shelf-glide";

const run = (from: number, hz: number, seconds: number) => {
  let m = { at: from, speed: 0 };
  const seen = [m.at];
  for (let i = 0; i < Math.round(seconds * hz); i++) seen.push((m = glide(m, 0, 1 / hz)).at);
  return seen;
};

test("llega sin pasarse y sin volver atrás", () => {
  const seen = run(5, 60, 1.5);
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i] <= seen[i - 1] && seen[i] >= 0);
  assert.equal(seen.at(-1), 0);
});

test("ningún fotograma se come más de un trozo pequeño del camino", () => {
  const seen = run(5, 60, 1);
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i - 1] - seen[i] < 5 * 0.08);
});

test("a 60 y a 120 Hz va igual", () => {
  assert.ok(Math.abs(run(3, 60, 0.3).at(-1)! - run(3, 120, 0.3).at(-1)!) < 1e-6);
});

test("dura menos de medio segundo, esté cerca o lejos", () => {
  assert.equal(glideMs(0), 0);
  assert.equal(glideMs(NEARLY), 0);
  for (const d of [1, 2, 3, 5]) assert.ok(glideMs(d) > 250 && glideMs(d) < 500, `${d}: ${glideMs(d)}`);
  assert.equal(glideMs(-3), glideMs(3));
});

test("va al disco que se ha tocado, por el lado en que se ve", () => {
  assert.equal(nearestSpot(40, 1, 41), -1);
  assert.equal(nearestSpot(3, 1, 41), 3);
  assert.equal(nearestSpot(14, 1, 18), -4);
  assert.equal(nearestSpot(2, 5, Infinity), 2);
});
