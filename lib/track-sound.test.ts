import assert from "node:assert/strict";
import { test } from "node:test";
import { minutesOf, recordIdOf, trackSound } from "./track-sound";
import type { Vinyl } from "./types";

test("una canción que suena se reconoce como de su disco", () => {
  const v = { id: "rosalia-motomami", title: "Motomami" } as Vinyl;
  const t = trackSound(v, 3, "Bulerías", "https://p.test/1");
  assert.equal(recordIdOf(t.id), v.id);
  assert.equal(recordIdOf(v.id), v.id);
  assert.equal(t.album, "Motomami");
});

test("los minutos de una cara, y nada si falta alguna duración", () => {
  assert.equal(minutesOf(["3:30", "4:30"]), "8 min");
  assert.equal(minutesOf(["1:00:00", "5:00"]), "1 h 5 min");
  assert.equal(minutesOf(["3:30", ""]), null);
  assert.equal(minutesOf([]), null);
});
