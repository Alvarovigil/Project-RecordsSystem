import assert from "node:assert/strict";
import { test } from "node:test";
import { faceAt, facesOf } from "./print";

const track = (position: string, title: string) => ({ position, title, duration: "" });

test("cada cara con sus canciones, y en cuál cae cada una", () => {
  const faces = facesOf([track("A1", "uno"), track("A2", "dos"), track("", "Mov II"), track("B1", "tres"), track("C1", "cuatro")]);
  assert.deepEqual(faces.map((f) => [f.side, f.songs]), [
    ["A", ["uno", "dos"]],
    ["B", ["tres"]],
    ["C", ["cuatro"]],
  ]);
  assert.deepEqual([0, 1, 2, 3].map((n) => faceAt(faces, n)), [0, 0, 1, 2]);
});

test("sin lista no hay caras, y no falla", () => {
  assert.deepEqual(facesOf([]), []);
  assert.equal(faceAt([], 3), 0);
});
