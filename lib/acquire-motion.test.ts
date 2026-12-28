import assert from "node:assert/strict";
import { test } from "node:test";
import { ACQUIRE, acquireAt, acquireFrames } from "./acquire-motion";

test("empieza en su sitio y acaba arriba y sin verse", () => {
  assert.deepEqual(acquireAt(0), { scale: 1, up: 0, opacity: 1 });
  const end = acquireAt(ACQUIRE.ms);
  assert.equal(end.opacity, 0);
  assert.equal(end.up, ACQUIRE.rise);
});

test("no empieza a irse hasta que el check se ha visto", () => {
  assert.ok(ACQUIRE.go > ACQUIRE.check.at + ACQUIRE.check.ms);
  assert.equal(acquireAt(ACQUIRE.go).opacity, 1);
});

test("nunca cae: solo sube", () => {
  let last = 0;
  for (let t = 0; t <= ACQUIRE.ms; t += 20) {
    const { up } = acquireAt(t);
    assert.ok(up >= last);
    last = up;
  }
});

test("con menos movimiento, solo se funde", () => {
  for (const f of acquireFrames(true)) assert.equal(f.transform, "translateY(0.00%) scale(1.0000)".replace("0.00", String(f.transform).includes("-0.00") ? "-0.00" : "0.00"));
  assert.equal(acquireFrames(true).at(-1)?.opacity, 0);
});
