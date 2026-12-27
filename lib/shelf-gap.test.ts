import assert from "node:assert/strict";
import { test } from "node:test";
import { gapShift, landing } from "./shelf-gap";

/** la tira de verdad: quitar uno y comprobar que cada disco sale de donde estaba */
function check(size: number, gone: number, loops: boolean) {
  const before = Array.from({ length: size }, (_, i) => i);
  const after = before.filter((i) => i !== gone);
  const { at, tail } = landing(gone, after.length, loops);
  const mod = (n: number, m: number) => ((n % m) + m) % m;
  for (let d = -size * 2; d <= size * 2; d++) {
    if (!loops && (at + d < 0 || at + d >= after.length)) continue;
    const old = gone + d + gapShift(d, loops ? after.length : Infinity, tail);
    assert.equal(before[loops ? mod(old, size) : old], after[loops ? mod(at + d, after.length) : at + d], `${size}/${gone}/${d}`);
  }
}

test("cada disco sale del sitio en el que estaba", () => {
  for (const gone of [0, 4, 11]) check(12, gone, true);
  for (const gone of [0, 2, 5]) check(6, gone, false);
});

test("al irse el último de una lista corta, el centro pasa al de su izquierda", () => {
  assert.deepEqual(landing(5, 5, false), { at: 4, tail: true });
  assert.deepEqual(landing(11, 11, true), { at: 0, tail: false });
});
