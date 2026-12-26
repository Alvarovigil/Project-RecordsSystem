import assert from "node:assert/strict";
import { test } from "node:test";
import { at, fromHsv, inksOf, light, toHsv } from "./color";

const px = (...runs: [number, number[]][]) => runs.flatMap(([n, c]) => Array.from({ length: n }, () => [...c, 255]).flat());

test("lo vivo pesa más que lo grande, y siempre salen tres", () => {
  const inks = inksOf(px([900, [70, 60, 80]], [120, [240, 110, 20]]));
  assert.equal(inks.length, 3);
  assert.ok(Math.abs(toHsv(inks[0])[0] - 25) < 8);
});

test("una portada en blanco y negro se pinta con la paleta de la casa", () => {
  assert.equal(inksOf(px([50, [0, 0, 0]], [50, [250, 250, 250]])).length, 3);
});

test("cambiar la luz no cambia el tono", () => {
  const blue = fromHsv([210, 0.8, 0.5]);
  assert.ok(Math.abs(toHsv(at(blue, 0.1))[0] - 210) < 2);
  assert.ok(Math.abs(light(at(blue, 0.5)) - 0.5) < 0.02);
});
