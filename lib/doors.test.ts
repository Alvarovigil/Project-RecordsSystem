import { test } from "node:test";
import assert from "node:assert/strict";
import { artistDoors, countryLabel, genreDoors, genreLabel } from "./doors";
import type { Vinyl } from "./types";

const v = (artist: string, genre: string | null, id = Math.random().toString(36)) =>
  ({ id, title: id, artist, genre }) as unknown as Vinyl;

test("los géneros se dicen en castellano, y los que no conocemos tal cual", () => {
  assert.equal(genreLabel("Electronic"), "Electrónica");
  assert.equal(genreLabel("Stage & Screen"), "Bandas sonoras");
  assert.equal(genreLabel("Vaporwave"), "Vaporwave");
  assert.equal(genreLabel(""), null);
  assert.equal(genreLabel(null), null);
});

test("las puertas de género cuentan y ordenan", () => {
  const doors = genreDoors([v("A", "Rock"), v("B", "Pop"), v("C", "Rock"), v("D", null)]);
  assert.deepEqual(
    doors.map((d) => [d.key, d.count]),
    [
      ["Rock", 2],
      ["Pop", 1],
    ],
  );
});

test("las de artista juntan nombres con número del catálogo y dejan fuera a «Various»", () => {
  const doors = artistDoors([v("Nirvana (2)", "Rock"), v("Nirvana", "Rock"), v("Various", "Pop"), v("Björk", "Pop")]);
  assert.deepEqual(
    doors.map((d) => [d.name, d.count]),
    [
      ["Nirvana", 2],
      ["Björk", 1],
    ],
  );
  assert.equal(doors[1].slug, "bjork");
});

test("los países también", () => {
  assert.equal(countryLabel("US"), "EE. UU.");
  assert.equal(countryLabel("Europe"), "Europa");
  assert.equal(countryLabel("Iceland"), "Iceland");
  assert.equal(countryLabel(null), null);
});
