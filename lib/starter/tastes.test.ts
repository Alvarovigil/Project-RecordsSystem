import test from "node:test";
import assert from "node:assert/strict";
import { wall } from "./tastes";

test("la bienvenida tiene cuatro tandas de siete, sin repetir", () => {
  assert.equal(wall().length, 28);
  assert.equal(new Set(wall().map((r) => r.id)).size, 28);
});
