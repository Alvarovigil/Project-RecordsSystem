import assert from "node:assert/strict";
import test from "node:test";
import { placeOf, type Layout } from "./stage";

const LAYOUTS: Layout[] = ["ring", "collage", "grid", "trio", "aside", "sleeve", "you", "page"];

test("nada se sale de media pantalla de ordenador, sea cual sea su forma", () => {
  for (const [w, h] of [[720, 900], [512, 768], [960, 1000], [1280, 700]])
    for (const layout of LAYOUTS)
      for (let n = 1; n <= 16; n++)
        for (let i = 0; i < n; i++) {
          const at = placeOf(layout, i, n, { w, h }, { out: true });
          if (!at) continue;
          assert.ok(Math.abs(at.x) + at.s / 2 <= w / 2, `${layout} ${i}/${n} en ${w}x${h}: ancho`);
          assert.ok(Math.abs(at.y) + at.s / 2 <= h / 2, `${layout} ${i}/${n} en ${w}x${h}: alto`);
        }
});

test("en la franja del teléfono, como mucho cinco fundas y alrededor del centro", () => {
  for (let n = 1; n <= 9; n++) {
    const all = Array.from({ length: n }, (_, i) => placeOf("collage", i, n, { w: 390, h: 170 }, { band: true })).filter((p) => p !== null);
    assert.equal(all.length, Math.min(n, 5));
    assert.ok(Math.abs(all.reduce((a, p) => a + p.x, 0)) < 1, `${n} centradas`);
    for (const p of all) assert.ok(Math.abs(p.x) + p.s / 2 <= 200, `${n} caben`);
  }
});

test("el vinilo sale de la funda cuando se ve, y vuelve cuando no", () => {
  const size = { w: 720, h: 900 };
  assert.equal(placeOf("sleeve", 0, 2, size)!.x, 0);
  assert.ok(placeOf("sleeve", 0, 2, size, { out: true })!.x > 60);
});
