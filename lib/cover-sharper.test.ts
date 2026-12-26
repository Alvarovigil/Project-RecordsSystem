import assert from "node:assert/strict";
import { test } from "node:test";
import { likeness } from "./cover-sharper";

/** una portada de mentira: un degradado con algo encima */
const cover = (f: (i: number) => number) => Array.from({ length: 24 * 24 }, (_, i) => f(i));
const one = cover((i) => 40 + (i % 24) * 6 + (i % 7 === 0 ? 60 : 0));

test("la misma portada, más clara o con menos contraste, sigue siendo la misma", () => {
  assert.ok(likeness(one, one) > 0.999);
  assert.ok(likeness(one, one.map((v) => v * 0.7 + 50)) > 0.999);
});

test("otra portada no se parece", () => {
  assert.ok(likeness(one, cover((i) => 40 + Math.floor(i / 24) * 6 + (i % 5 === 0 ? 60 : 0))) < 0.5);
});

test("una portada lisa no se da por igual a nada", () => {
  assert.ok(!(likeness(cover(() => 128), one) > 0.93));
});
