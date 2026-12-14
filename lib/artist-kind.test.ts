import { test } from "node:test";
import assert from "node:assert/strict";
import { releaseKind } from "./artist-kind";

test("lee el tipo de los descriptores del formato", () => {
  assert.equal(releaseKind(["Vinyl", "LP", "Album"]), "album");
  assert.equal(releaseKind("File, AAC, EP"), "ep");
  assert.equal(releaseKind("File, MP3, Single, 320"), "single");
  assert.equal(releaseKind(["Vinyl", '7"', "Single", "Limited Edition"]), "single");
  assert.equal(releaseKind("CD, Comp"), "compilation");
  assert.equal(releaseKind("4xLP, Comp + Box, Comp, Ltd"), "compilation");
  assert.equal(releaseKind(["Vinyl", "12\"", "45 RPM"]), "single");
  assert.equal(releaseKind("CD, Mini-Album"), "ep");
  assert.equal(releaseKind("2xLP, RE"), "album");
});

test("un directo se reconoce por el título", () => {
  assert.equal(releaseKind(["File", "FLAC", "Album"], "Live Versions"), "live");
  assert.equal(releaseKind(null, "Daytrotter Studio 10/12/2010"), "live");
  assert.equal(releaseKind("LP, Album", "En Directo Desde Madrid"), "live");
  assert.equal(releaseKind("LP, Album", "Oliver"), "album");
});

test("sin señal no inventa", () => {
  assert.equal(releaseKind(undefined), null);
  assert.equal(releaseKind(""), null);
  assert.equal(releaseKind(["CD", "Promo"]), null);
});
