import test from "node:test";
import assert from "node:assert/strict";
import { SOUNDS, anniversaryYear, isRare, isSound, onePerArtist, tidyTitle } from "./catalogue-picks";

test("los nombres, sin los apuntes del catálogo", () => {
  assert.equal(tidyTitle("Anri (2) = 杏里* - Timely!! = タイムリー"), "Anri - Timely!!");
  assert.equal(tidyTitle("山下達郎* - Spacy"), "山下達郎 - Spacy");
  assert.equal(tidyTitle("Kano - I'm Ready / Holly Dolly"), "Kano - I'm Ready / Holly Dolly");
});

test("cada sonido, una sola vez y con sus géneros", () => {
  assert.equal(new Set(SOUNDS.map((s) => s.key)).size, SOUNDS.length);
  assert.ok(SOUNDS.every((s) => s.genres.length > 0 && isSound(s.key)));
  assert.ok(!isSound("loquesea"));
});

test("raro es que lo tengan pocos y lo busquen cuatro veces más", () => {
  assert.ok(isRare(4411, 223));
  assert.ok(!isRare(9575, 42801));
  assert.ok(!isRare(15978, 2610));
  assert.ok(!isRare(10, 0));
});

test("un disco por artista, y el año de los cincuenta", () => {
  const rows = [{ title: "A - 1" }, { title: "a - 2" }, { title: "B - 1" }];
  assert.deepEqual(onePerArtist(rows).map((r) => r.title), ["A - 1", "B - 1"]);
  assert.equal(anniversaryYear(new Date(2026, 5, 1)), 1976);
  assert.equal(anniversaryYear(new Date(2026, 5, 1), 30), 1996);
});
