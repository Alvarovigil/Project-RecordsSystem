import assert from "node:assert/strict";
import { test } from "node:test";
import { formatWords } from "./format-words";

test("el formato se dice en español y sin repetirse", () => {
  assert.deepEqual(formatWords(["2× Vinyl, LP, Album, Gatefold"]), ["2 vinilos", "LP", "Álbum", "Funda desplegable"]);
  assert.deepEqual(formatWords(["Vinyl, LP, Red Translucent", "Vinyl, LP"]), ["Vinilo", "LP", "Red Translucent"]);
});
